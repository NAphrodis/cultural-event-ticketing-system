"use client";

import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
} from "react";

import AuthForm, {
  type AuthMode,
} from "@/components/AuthForm";

import styles from "./AuthModal.module.css";

interface AuthModalProps {
  isOpen: boolean;
  initialMode: AuthMode;
  onClose: () => void;
}

export default function AuthModal({
  isOpen,
  initialMode,
  onClose,
}: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    document.body.style.overflow = "hidden";

    dialogRef.current
      ?.querySelector<HTMLInputElement>("input")
      ?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== "Tab") {
        return;
      }

      const focusableElements =
        dialogRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])'
        );

      if (!focusableElements?.length) {
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (
        event.shiftKey &&
        document.activeElement === firstElement
      ) {
        event.preventDefault();
        lastElement.focus();
      } else if (
        !event.shiftKey &&
        document.activeElement === lastElement
      ) {
        event.preventDefault();
        firstElement.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;

      document.removeEventListener("keydown", handleKeyDown);

      previouslyFocused?.focus();
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  function handleBackdropMouseDown(
    event: MouseEvent<HTMLDivElement>
  ) {
    if (event.target === event.currentTarget) {
      onClose();
    }
  }

  return (
    <div
      className={styles.overlay}
      onMouseDown={handleBackdropMouseDown}
    >
      <div
        ref={dialogRef}
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-heading"
        aria-describedby="auth-modal-description"
      >
        <div className={styles.dialogHeader}>
          <div>
            <span className={styles.dialogEyebrow}>
              CULTURAL EVENTS
            </span>

            <h2
              id="auth-modal-heading"
              className={styles.dialogTitle}
            >
              Account access
            </h2>
          </div>

          <button
            type="button"
            className={styles.closeButton}
            onClick={onClose}
            aria-label="Close authentication dialog"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>

        <p
          id="auth-modal-description"
          className={styles.dialogDescription}
        >
          Sign in or create an account to continue.
        </p>

        <div
          className={styles.modeTabs}
          role="group"
          aria-label="Choose authentication option"
        >
          <button
            type="button"
            className={
              mode === "login"
                ? `${styles.modeTab} ${styles.activeTab}`
                : styles.modeTab
            }
            aria-pressed={mode === "login"}
            onClick={() => setMode("login")}
          >
            Sign in
          </button>

          <button
            type="button"
            className={
              mode === "signup"
                ? `${styles.modeTab} ${styles.activeTab}`
                : styles.modeTab
            }
            aria-pressed={mode === "signup"}
            onClick={() => setMode("signup")}
          >
            Register
          </button>
        </div>

        <AuthForm
          key={mode}
          mode={mode}
          variant="modal"
          showModeSwitch={false}
          onAuthenticated={onClose}
          onModeChange={setMode}
        />

        <p className={styles.securityNote}>
          Your account and access permissions are managed securely.
        </p>
      </div>
    </div>
  );
}
