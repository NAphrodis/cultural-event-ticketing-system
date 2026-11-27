"use client";

import {
  createClient,
  type AuthChangeEvent,
  type Session,
  type SupabaseClient,
  type User,
} from "@supabase/supabase-js";

export type AppRole = "organiser" | "attendee";

const AVATAR_BUCKET = "avatars";
const MAX_AVATAR_SIZE = 2 * 1024 * 1024;

const ALLOWED_AVATAR_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

let supabaseBrowserClient: SupabaseClient | null = null;

/**
 * Creates one reusable Supabase browser client.
 */
export function getSupabaseBrowserClient(): SupabaseClient {
  if (typeof window === "undefined") {
    throw new Error(
      "Supabase browser client cannot be used during server rendering."
    );
  }

  if (supabaseBrowserClient) {
    return supabaseBrowserClient;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!supabaseUrl) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL is not configured.");
  }

  if (!publishableKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is not configured."
    );
  }

  try {
    new URL(supabaseUrl);
  } catch {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL is not a valid URL.");
  }

  supabaseBrowserClient = createClient(supabaseUrl, publishableKey, {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
      flowType: "pkce",
    },
  });

  return supabaseBrowserClient;
}

/**
 * Reads the trusted application role from app_metadata.
 * Django remains responsible for authorization.
 */
export function getAppRole(user: User | null): AppRole | null {
  if (!user) {
    return null;
  }

  return user.app_metadata?.role === "organiser"
    ? "organiser"
    : "attendee";
}

/**
 * Registers a new user using email and password.
 * The client must not assign organiser privileges.
 */
export async function signUpWithEmail(
  email: string,
  password: string
) {
  return getSupabaseBrowserClient().auth.signUp({
    email: email.trim(),
    password,
  });
}

/**
 * Signs in an existing user.
 */
export async function signInWithEmail(
  email: string,
  password: string
) {
  return getSupabaseBrowserClient().auth.signInWithPassword({
    email: email.trim(),
    password,
  });
}

/**
 * Sends a password recovery email to the supplied address.
 * The recovery link redirects the user to the reset-password page.
 */
export async function resetPasswordForEmail(email: string) {
  const redirectTo = `${window.location.origin}/reset-password`;

  return getSupabaseBrowserClient().auth.resetPasswordForEmail(
    email.trim(),
    {
      redirectTo,
    }
  );
}

/**
 * Updates the password of the currently authenticated user.
 * Supabase requires a valid authentication session.
 */
export async function updatePassword(newPassword: string) {
  return getSupabaseBrowserClient().auth.updateUser({
    password: newPassword,
  });
}

/**
 * Signs out the current user.
 */
export async function signOutCurrentUser() {
  return getSupabaseBrowserClient().auth.signOut();
}

/**
 * Retrieves the current browser session.
 */
export async function getCurrentSession(): Promise<Session | null> {
  const { data, error } =
    await getSupabaseBrowserClient().auth.getSession();

  if (error) {
    throw error;
  }

  return data.session;
}

/**
 * Returns the current access token for authenticated Django requests.
 */
export async function getCurrentAccessToken(): Promise<string | null> {
  const session = await getCurrentSession();

  return session?.access_token ?? null;
}

/**
 * Retrieves the current user from Supabase Auth.
 */
export async function getCurrentUser(): Promise<User | null> {
  const { data, error } =
    await getSupabaseBrowserClient().auth.getUser();

  if (error) {
    throw error;
  }

  return data.user;
}

/**
 * Validates an avatar before uploading.
 */
function validateAvatar(file: File): void {
  if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
    throw new Error("Choose a JPEG, PNG, or WebP image.");
  }

  if (file.size === 0) {
    throw new Error("The selected image is empty.");
  }

  if (file.size > MAX_AVATAR_SIZE) {
    throw new Error("The image must not exceed 2 MB.");
  }
}

/**
 * Checks that a stored avatar path belongs to the current user.
 */
function isOwnAvatarPath(
  path: unknown,
  userId: string
): path is string {
  return (
    typeof path === "string" &&
    path.startsWith(`${userId}/`) &&
    !path.includes("..")
  );
}

/**
 * Uploads a new avatar and updates the user's Auth metadata.
 *
 * The previous avatar is deleted only after the new avatar
 * has been uploaded and its metadata has been saved.
 */
export async function uploadAvatar(file: File) {
  validateAvatar(file);

  const supabase = getSupabaseBrowserClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) {
    throw userError;
  }

  if (!user) {
    throw new Error("You must be signed in to upload an avatar.");
  }

  const extensionByType: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  };

  const extension = extensionByType[file.type];

  const newPath =
    `${user.id}/${crypto.randomUUID()}.${extension}`;

  const oldPath = user.user_metadata?.avatar_path;

  const { error: uploadError } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(newPath, file, {
      cacheControl: "3600",
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    throw uploadError;
  }

  const {
    data: { publicUrl },
  } = supabase.storage
    .from(AVATAR_BUCKET)
    .getPublicUrl(newPath);

  const { data: updatedData, error: updateError } =
    await supabase.auth.updateUser({
      data: {
        avatar_url: publicUrl,
        avatar_path: newPath,
      },
    });

  if (updateError) {
    // Roll back the newly uploaded file if metadata update fails.
    await supabase.storage
      .from(AVATAR_BUCKET)
      .remove([newPath]);

    throw updateError;
  }

  // Delete the previous avatar only after successful replacement.
  if (
    isOwnAvatarPath(oldPath, user.id) &&
    oldPath !== newPath
  ) {
    const { error: cleanupError } = await supabase.storage
      .from(AVATAR_BUCKET)
      .remove([oldPath]);

    if (cleanupError) {
      console.warn(
        "New avatar saved, but the previous avatar could not be deleted.",
        cleanupError
      );
    }
  }

  return {
    user: updatedData.user,
    avatarUrl: publicUrl,
    avatarPath: newPath,
  };
}

/**
 * Removes the current user's avatar.
 */
export async function removeAvatar() {
  const supabase = getSupabaseBrowserClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError) {
    throw userError;
  }

  if (!user) {
    throw new Error("You must be signed in to remove your avatar.");
  }

  const oldPath = user.user_metadata?.avatar_path;

  // Clear the profile metadata first.
  const { data, error } = await supabase.auth.updateUser({
    data: {
      avatar_url: null,
      avatar_path: null,
    },
  });

  if (error) {
    throw error;
  }

  // Remove the old file only if it belongs to this user.
  if (isOwnAvatarPath(oldPath, user.id)) {
    const { error: deleteError } = await supabase.storage
      .from(AVATAR_BUCKET)
      .remove([oldPath]);

    if (deleteError) {
      console.warn(
        "Avatar removed from profile, but the stored file could not be deleted.",
        deleteError
      );
    }
  }

  return data.user;
}

/**
 * Subscribes to Supabase authentication state changes.
 * Returns the subscription so components can unsubscribe on cleanup.
 */
export function subscribeToAuthChanges(
  callback: (
    event: AuthChangeEvent,
    session: Session | null
  ) => void
) {
  const { data } =
    getSupabaseBrowserClient().auth.onAuthStateChange(callback);

  return data.subscription;
}