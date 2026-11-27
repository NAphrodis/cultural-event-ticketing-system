
"use client";
import "./page.css";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ChangeEvent,
} from "react";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";

import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

import {
  getAppRole,
  getCurrentUser,
  removeAvatar,
  subscribeToAuthChanges,
  uploadAvatar,
} from "@/lib/supabase";
import { getSupabaseBrowserClient } from "@/lib/supabase";

function getDisplayName(user: User): string {
  const fullName = user.user_metadata?.full_name;
  const name = user.user_metadata?.name;

  if (typeof fullName === "string" && fullName.trim()) {
    return fullName.trim();
  }

  if (typeof name === "string" && name.trim()) {
    return name.trim();
  }

  return user.email?.split("@")[0] ?? "User";
}

function getAvatarUrl(user: User): string | null {
  const avatarUrl = user.user_metadata?.avatar_url;

  return typeof avatarUrl === "string" && avatarUrl.trim()
    ? avatarUrl
    : null;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return "Something went wrong. Please try again.";
}

export default function AccountSettingsPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [pageError, setPageError] = useState("");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");

  const [isSavingName, setIsSavingName] = useState(false);
  const [isSavingEmail, setIsSavingEmail] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isRemovingAvatar, setIsRemovingAvatar] = useState(false);

  const [nameMessage, setNameMessage] = useState("");
  const [nameError, setNameError] = useState("");

  const [emailMessage, setEmailMessage] = useState("");
  const [emailError, setEmailError] = useState("");

  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");

  const [avatarMessage, setAvatarMessage] = useState("");
  const [avatarError, setAvatarError] = useState("");

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const syncUser = useCallback((nextUser: User | null) => {
    setUser(nextUser);

    if (nextUser) {
      setFullName(getDisplayName(nextUser));
      setEmail(nextUser.email ?? "");
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadUser() {
      try {
        const currentUser = await getCurrentUser();

        if (!isMounted) return;

        if (!currentUser) {
          setUser(null);
          setPageError("You need to sign in to access account settings.");
          return;
        }

        syncUser(currentUser);
      } catch (error) {
        if (isMounted) {
          setPageError(getErrorMessage(error));
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    }

    loadUser();

    const subscription = subscribeToAuthChanges((_event, session) => {
      if (!isMounted) return;

      syncUser(session?.user ?? null);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [syncUser]);

  async function handleNameSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setNameMessage("");
    setNameError("");

    const trimmedName = fullName.trim();

    if (!trimmedName) {
      setNameError("Please enter your name.");
      return;
    }

    if (trimmedName.length > 80) {
      setNameError("Your name must not exceed 80 characters.");
      return;
    }

    setIsSavingName(true);

    try {
      const { data, error } =
        await getSupabaseBrowserClient().auth.updateUser({
          data: {
            full_name: trimmedName,
          },
        });

      if (error) throw error;

      if (data.user) {
        syncUser(data.user);
      }

      setNameMessage("Your name has been updated.");
    } catch (error) {
      setNameError(getErrorMessage(error));
    } finally {
      setIsSavingName(false);
    }
  }

  async function handleEmailSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setEmailMessage("");
    setEmailError("");

    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      setEmailError("Please enter an email address.");
      return;
    }

    if (trimmedEmail.toLowerCase() === user?.email?.toLowerCase()) {
      setEmailError("This is already your current email address.");
      return;
    }

    setIsSavingEmail(true);

    try {
      const { error } =
        await getSupabaseBrowserClient().auth.updateUser({
          email: trimmedEmail,
        });

      if (error) throw error;

      setEmailMessage(
        "Email change requested. Check your email and complete the verification process before the new address becomes active."
      );
    } catch (error) {
      setEmailError(getErrorMessage(error));
    } finally {
      setIsSavingEmail(false);
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setPasswordMessage("");
    setPasswordError("");

    if (newPassword.length < 8) {
      setPasswordError("Your new password must contain at least 8 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("The passwords do not match.");
      return;
    }

    setIsSavingPassword(true);

    try {
      const { error } =
        await getSupabaseBrowserClient().auth.updateUser({
          password: newPassword,
        });

      if (error) throw error;

      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage("Your password has been updated.");
    } catch (error) {
      setPasswordError(getErrorMessage(error));
    } finally {
      setIsSavingPassword(false);
    }
  }

  async function handleAvatarChange(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    if (!file) return;

    setAvatarMessage("");
    setAvatarError("");
    setIsUploadingAvatar(true);

    try {
      const result = await uploadAvatar(file);

      syncUser(result.user);
      setAvatarMessage("Your profile picture has been updated.");
    } catch (error) {
      setAvatarError(getErrorMessage(error));
    } finally {
      setIsUploadingAvatar(false);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  async function handleRemoveAvatar() {
    setAvatarMessage("");
    setAvatarError("");
    setIsRemovingAvatar(true);

    try {
      const updatedUser = await removeAvatar();

      syncUser(updatedUser);
      setAvatarMessage("Your profile picture has been removed.");
    } catch (error) {
      setAvatarError(getErrorMessage(error));
    } finally {
      setIsRemovingAvatar(false);
    }
  }

  const avatarUrl = user ? getAvatarUrl(user) : null;
  const displayName = user ? getDisplayName(user) : "";
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");

  const role = user ? getAppRole(user) : null;

  if (isLoading) {
    return (
      <>
        <SiteHeader />
        <main className="account-settings-page">
          <div className="account-settings-container">
            <div className="account-loading">
              <div className="account-loading-spinner" />
              <p>Loading your account settings...</p>
            </div>
          </div>
        </main>
        <SiteFooter />
      </>
    );
  }

  if (!user) {
    return (
      <>
        <SiteHeader />
        <main className="account-settings-page">
          <div className="account-settings-container">
            <section className="account-access-panel">
              <div className="account-access-icon">!</div>
              <h1>Sign in required</h1>
              <p>
                {pageError ||
                  "Please sign in to view and manage your account settings."}
              </p>
              <Link href="/login" className="account-primary-button">
                Go to sign in
              </Link>
            </section>
          </div>
        </main>
        <SiteFooter />
      </>
    );
  }

  return (
    <>
      <SiteHeader />

      <main className="account-settings-page">
        <div className="account-settings-container">
          <header className="account-page-heading">
            <div>
              <span className="account-eyebrow">YOUR ACCOUNT</span>
              <h1>Account Settings</h1>
              <p>
                Manage your personal information and keep your account secure.
              </p>
            </div>

            <Link href="/" className="account-back-link">
              <span aria-hidden="true">←</span>
              Back to events
            </Link>
          </header>

          <div className="account-settings-layout">
            <aside className="account-sidebar">
              <div className="account-sidebar-profile">
                <div className="account-avatar">
                  {avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={avatarUrl} alt="Your profile" />
                  ) : (
                    <span>{initials || "U"}</span>
                  )}
                </div>

                <div className="account-sidebar-identity">
                  <strong>{displayName}</strong>
                  <span>{user.email}</span>
                </div>
              </div>

              <nav className="account-settings-nav" aria-label="Account settings">
                <a href="#profile" className="account-nav-link active">
                  <span className="account-nav-icon" aria-hidden="true">
                    ◉
                  </span>
                  Profile information
                </a>

                <a href="#email" className="account-nav-link">
                  <span className="account-nav-icon" aria-hidden="true">
                    @
                  </span>
                  Email address
                </a>

                <a href="#password" className="account-nav-link">
                  <span className="account-nav-icon" aria-hidden="true">
                    ◈
                  </span>
                  Password & security
                </a>
              </nav>

              <div className="account-sidebar-footer">
                <span className="account-status-dot" />
                <span>Signed in</span>
                <span className="account-role-label">
                  {role ?? "Account"}
                </span>
              </div>
            </aside>

            <div className="account-settings-content">
              <section
                id="profile"
                className="account-settings-card"
                aria-labelledby="profile-heading"
              >
                <div className="account-card-heading">
                  <div>
                    <span className="account-section-label">PERSONAL DETAILS</span>
                    <h2 id="profile-heading">Profile information</h2>
                    <p>
                      Update the name and profile picture associated with your
                      account.
                    </p>
                  </div>
                </div>

                <div className="account-avatar-editor">
                  <div className="account-avatar account-avatar-large">
                    {avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={avatarUrl} alt="Your profile" />
                    ) : (
                      <span>{initials || "U"}</span>
                    )}
                  </div>

                  <div className="account-avatar-actions">
                    <strong>Profile picture</strong>
                    <p>JPEG, PNG or WebP. Maximum file size: 2 MB.</p>

                    <div className="account-button-row">
                      <button
                        type="button"
                        className="account-secondary-button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isUploadingAvatar || isRemovingAvatar}
                      >
                        {isUploadingAvatar
                          ? "Uploading..."
                          : "Upload picture"}
                      </button>

                      {avatarUrl && (
                        <button
                          type="button"
                          className="account-text-button account-danger-text"
                          onClick={handleRemoveAvatar}
                          disabled={isUploadingAvatar || isRemovingAvatar}
                        >
                          {isRemovingAvatar ? "Removing..." : "Remove"}
                        </button>
                      )}
                    </div>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleAvatarChange}
                      hidden
                    />
                  </div>
                </div>

                {avatarMessage && (
                  <p className="account-feedback success" role="status">
                    {avatarMessage}
                  </p>
                )}

                {avatarError && (
                  <p className="account-feedback error" role="alert">
                    {avatarError}
                  </p>
                )}

                <div className="account-form-divider" />

                <form onSubmit={handleNameSubmit} className="account-form">
                  <div className="account-field">
                    <label htmlFor="fullName">Full name</label>
                    <input
                      id="fullName"
                      type="text"
                      value={fullName}
                      onChange={(event) => setFullName(event.target.value)}
                      placeholder="Enter your full name"
                      maxLength={80}
                      autoComplete="name"
                      required
                    />
                    <span className="account-field-hint">
                      This is the name displayed on your account.
                    </span>
                  </div>

                  {nameMessage && (
                    <p className="account-feedback success" role="status">
                      {nameMessage}
                    </p>
                  )}

                  {nameError && (
                    <p className="account-feedback error" role="alert">
                      {nameError}
                    </p>
                  )}

                  <div className="account-form-actions">
                    <button
                      type="submit"
                      className="account-primary-button"
                      disabled={isSavingName}
                    >
                      {isSavingName ? "Saving..." : "Save changes"}
                    </button>
                  </div>
                </form>
              </section>

              <section
                id="email"
                className="account-settings-card"
                aria-labelledby="email-heading"
              >
                <div className="account-card-heading">
                  <div>
                    <span className="account-section-label">CONTACT DETAILS</span>
                    <h2 id="email-heading">Email address</h2>
                    <p>
                      Your email address is used to sign in and receive account
                      communications.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleEmailSubmit} className="account-form">
                  <div className="account-field">
                    <label htmlFor="emailAddress">Email address</label>
                    <input
                      id="emailAddress"
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                      required
                    />
                    <span className="account-field-hint">
                      Changing your email may require verification through your
                      email inbox.
                    </span>
                  </div>

                  {emailMessage && (
                    <p className="account-feedback success" role="status">
                      {emailMessage}
                    </p>
                  )}

                  {emailError && (
                    <p className="account-feedback error" role="alert">
                      {emailError}
                    </p>
                  )}

                  <div className="account-form-actions">
                    <button
                      type="submit"
                      className="account-primary-button"
                      disabled={isSavingEmail}
                    >
                      {isSavingEmail ? "Updating..." : "Update email"}
                    </button>
                  </div>
                </form>
              </section>

              <section
                id="password"
                className="account-settings-card"
                aria-labelledby="password-heading"
              >
                <div className="account-card-heading">
                  <div>
                    <span className="account-section-label">ACCOUNT SECURITY</span>
                    <h2 id="password-heading">Password & security</h2>
                    <p>
                      Choose a strong password to help protect your account.
                    </p>
                  </div>
                </div>

                <form onSubmit={handlePasswordSubmit} className="account-form">
                  <div className="account-field">
                    <label htmlFor="newPassword">New password</label>
                    <input
                      id="newPassword"
                      type="password"
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      placeholder="Enter a new password"
                      autoComplete="new-password"
                      minLength={8}
                      required
                    />
                    <span className="account-field-hint">
                      Use at least 8 characters.
                    </span>
                  </div>

                  <div className="account-field">
                    <label htmlFor="confirmPassword">
                      Confirm new password
                    </label>
                    <input
                      id="confirmPassword"
                      type="password"
                      value={confirmPassword}
                      onChange={(event) =>
                        setConfirmPassword(event.target.value)
                      }
                      placeholder="Enter the new password again"
                      autoComplete="new-password"
                      minLength={8}
                      required
                    />
                  </div>

                  {passwordMessage && (
                    <p className="account-feedback success" role="status">
                      {passwordMessage}
                    </p>
                  )}

                  {passwordError && (
                    <p className="account-feedback error" role="alert">
                      {passwordError}
                    </p>
                  )}

                  <div className="account-form-actions">
                    <button
                      type="submit"
                      className="account-primary-button"
                      disabled={isSavingPassword}
                    >
                      {isSavingPassword ? "Updating..." : "Update password"}
                    </button>
                  </div>
                </form>
              </section>

              <div className="account-security-note">
                <span className="account-security-icon" aria-hidden="true">
                  ◈
                </span>
                <div>
                  <strong>Your account security matters</strong>
                  <p>
                    Keep your sign-in details private. Cultural Events will
                    never ask you to share your password.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
