
"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";

import {
  getAppRole,
  uploadAvatar,
  removeAvatar,
} from "@/lib/supabase";

import styles from "./ProfileMenu.module.css";

interface ProfileMenuProps {
  user: User;
  onUserUpdated: (user: User) => void;
}

export default function ProfileMenu({
  user,
  onUserUpdated,
}: ProfileMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const avatarUrl =
    typeof user.user_metadata?.avatar_url === "string"
      ? user.user_metadata.avatar_url
      : null;

  const displayName =
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    user.email?.split("@")[0] ||
    "User";

  const initials = String(displayName)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part: string) => part.charAt(0).toUpperCase())
    .join("");

  const role = getAppRole(user);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  async function handleFileChange(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];

    if (!file) return;

    setError(null);
    setIsUploading(true);

    try {
      const result = await uploadAvatar(file);

      if (result.user) {
        onUserUpdated(result.user);
      }

      setIsOpen(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to upload your profile photo."
      );
    } finally {
      setIsUploading(false);
      event.target.value = "";
    }
  }

  async function handleRemoveAvatar() {
    setError(null);
    setIsRemoving(true);

    try {
      const updatedUser = await removeAvatar();
      onUserUpdated(updatedUser);
      setIsOpen(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to remove your profile photo."
      );
    } finally {
      setIsRemoving(false);
    }
  }

  return (
    <div className={styles.wrapper} ref={containerRef}>
      <button
        type="button"
        className={styles.avatarButton}
        onClick={() => {
          setError(null);
          setIsOpen((current) => !current);
        }}
        aria-label="Open profile menu"
        aria-expanded={isOpen}
        aria-haspopup="menu"
        disabled={isUploading || isRemoving}
      >
        <span className={styles.avatar}>
          {avatarUrl ? (
            <Image
              src={avatarUrl}
              alt="Profile photo"
              fill
              sizes="42px"
              unoptimized
            />
          ) : (
            <span>{initials || "U"}</span>
          )}
        </span>

        <span className={styles.chevron} aria-hidden="true">
          ▾
        </span>
      </button>

      {isOpen && (
        <div className={styles.dropdown} role="menu">
          <div className={styles.profileInfo}>
            <strong>{displayName}</strong>
            <span>{user.email}</span>

            {role && (
              <small className={styles.role}>
                {role}
              </small>
            )}
          </div>

          <div className={styles.separator} />

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className={styles.fileInput}
            onChange={handleFileChange}
            aria-label="Choose a profile photo"
          />

          <button
            type="button"
            className={styles.menuItem}
            role="menuitem"
            disabled={isUploading || isRemoving}
            onClick={() => fileInputRef.current?.click()}
          >
            <span aria-hidden="true">▧</span>
            {isUploading ? "Uploading photo..." : "Change photo"}
          </button>

          {avatarUrl && (
            <button
              type="button"
              className={`${styles.menuItem} ${styles.removeItem}`}
              role="menuitem"
              disabled={isUploading || isRemoving}
              onClick={handleRemoveAvatar}
            >
              <span aria-hidden="true">×</span>
              {isRemoving ? "Removing photo..." : "Remove photo"}
            </button>
          )}

          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}

          {role === "attendee" && (
            <>
              <div className={styles.separator} />

              <Link
                href="/account/settings"
                className={styles.menuItem}
                role="menuitem"
                onClick={() => setIsOpen(false)}
              >
                <span aria-hidden="true">⚙</span>
                My Account
              </Link>
            </>
          )}

          <div className={styles.separator} />

          <p className={styles.footerText}>
            Manage your Cultural Events profile
          </p>
        </div>
      )}
    </div>
  );
}
