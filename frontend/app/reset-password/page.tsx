
"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";

import {
  getSupabaseBrowserClient,
  updatePassword,
} from "@/lib/supabase";

import styles from "@/components/AuthForm.module.css";

type RecoveryStatus =
  | "checking"
  | "ready"
  | "invalid"
  | "updated";

export default function ResetPasswordPage() {
  const [status, setStatus] = useState<RecoveryStatus>("checking");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Password strength requirements
  const passwordRequirements = [
    {
      label: "At least 12 characters",
      met: password.length >= 12,
    },
    {
      label: "At least one uppercase letter (A-Z)",
      met: /[A-Z]/.test(password),
    },
    {
      label: "At least one lowercase letter (a-z)",
      met: /[a-z]/.test(password),
    },
    {
      label: "At least one number (0-9)",
      met: /[0-9]/.test(password),
    },
    {
      label: "At least one special character (!@#$%)",
      met: /[^A-Za-z0-9]/.test(password),
    },
  ];

  const completedRequirements = passwordRequirements.filter(
    (requirement) => requirement.met
  ).length;

  const isStrongPassword = completedRequirements === 5;

  const passwordsMatch =
    confirmPassword.length > 0 && password === confirmPassword;

  const strengthLabel =
    completedRequirements <= 2
      ? "Weak"
      : completedRequirements <= 4
        ? "Almost there"
        : "Strong";

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();

    let isMounted = true;
    let recoveryDetected = false;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!isMounted) {
        return;
      }

      if (event === "PASSWORD_RECOVERY" && session) {
        recoveryDetected = true;
        setStatus("ready");
        setErrorMessage(null);
        return;
      }

      if (event === "SIGNED_OUT") {
        setStatus("invalid");
      }
    });

    async function verifyRecoverySession() {
      try {
        const {
          data: { session },
          error,
        } = await supabase.auth.getSession();

        if (!isMounted || recoveryDetected) {
          return;
        }

        if (error || !session) {
          setStatus("invalid");
          return;
        }

        // A session alone is not proof that the user followed
        // a password recovery link.
        setStatus("invalid");
      } catch {
        if (isMounted) {
          setStatus("invalid");
        }
      }
    }

    void verifyRecoverySession();

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setErrorMessage(null);

    if (isSubmitting) {
      return;
    }

    if (!isStrongPassword) {
      setErrorMessage(
        "Please meet all the password requirements before continuing."
      );
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage("The passwords do not match.");
      return;
    }

    setIsSubmitting(true);

    try {
      const { error } = await updatePassword(password);

      if (error) {
        throw error;
      }

      setPassword("");
      setConfirmPassword("");
      setStatus("updated");
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Your password could not be updated. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const eyeIcon = (visible: boolean) => (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {visible ? (
        <>
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
          <circle cx="12" cy="12" r="3" />
        </>
      ) : (
        <>
          <path d="m3 3 18 18" />
          <path d="M10.6 5.2A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a15.7 15.7 0 0 1-3.1 3.9" />
          <path d="M6.2 6.2C3.5 8 2 12 2 12s3.5 7 10 7a10.6 10.6 0 0 0 5.8-1.7" />
        </>
      )}
    </svg>
  );

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <section className={styles.card}>
          <p className={styles.eyebrow}>Cultural Events</p>

          {status === "checking" && (
            <>
              <h1 className={styles.title}>Verifying your link</h1>

              <p className={styles.description}>
                Please wait while we verify your password recovery session.
              </p>
            </>
          )}

          {status === "invalid" && (
            <>
              <h1 className={styles.title}>Reset link unavailable</h1>

              <p className={styles.description}>
                This password reset link is invalid, expired, or has already
                been used. Please request a new password reset link.
              </p>

              <Link href="/login" className={styles.submitButton}>
                Return to Sign in
              </Link>
            </>
          )}

          {status === "ready" && (
            <>
              <h1 className={styles.title}>Create a new password</h1>

              <p className={styles.description}>
                Create a strong password to help protect your account.
              </p>

              <form className={styles.form} onSubmit={handleSubmit}>
                {/* New password */}
                <div className={styles.field}>
                  <label htmlFor="new-password" className={styles.label}>
                    New password
                  </label>

                  <div style={{ position: "relative" }}>
                    <input
                      id="new-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      className={styles.input}
                      style={{ paddingRight: "48px" }}
                      placeholder="Enter your new password"
                      autoComplete="new-password"
                      value={password}
                      onChange={(event) =>
                        setPassword(event.target.value)
                      }
                      minLength={12}
                      required
                      disabled={isSubmitting}
                    />

                    <button
                      type="button"
                      onClick={() => setShowPassword((previous) => !previous)}
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                      aria-pressed={showPassword}
                      disabled={isSubmitting}
                      style={{
                        position: "absolute",
                        right: "12px",
                        top: "50%",
                        transform: "translateY(-50%)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: "4px",
                        border: "none",
                        background: "transparent",
                        color: "inherit",
                        cursor: "pointer",
                      }}
                    >
                      {eyeIcon(showPassword)}
                    </button>
                  </div>

                  {/* Password strength */}
                  {password.length > 0 && (
                    <div style={{ marginTop: "12px" }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginBottom: "7px",
                          fontSize: "13px",
                        }}
                      >
                        <span>Password strength</span>

                        <strong
                          style={{
                            color: isStrongPassword
                              ? "#16a34a"
                              : completedRequirements <= 2
                                ? "#dc2626"
                                : "#d97706",
                          }}
                        >
                          {strengthLabel}
                        </strong>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          gap: "5px",
                          width: "100%",
                        }}
                      >
                        {passwordRequirements.map((requirement, index) => (
                          <div
                            key={requirement.label}
                            style={{
                              flex: 1,
                              height: "5px",
                              borderRadius: "10px",
                              background:
                                index < completedRequirements
                                  ? isStrongPassword
                                    ? "#16a34a"
                                    : "#d97706"
                                  : "rgba(128, 128, 128, 0.25)",
                            }}
                          />
                        ))}
                      </div>

                      <p
                        style={{
                          fontSize: "13px",
                          fontWeight: 600,
                          marginTop: "14px",
                          marginBottom: "8px",
                        }}
                      >
                        Your password should contain:
                      </p>

                      <ul
                        style={{
                          listStyle: "none",
                          padding: 0,
                          margin: 0,
                          display: "grid",
                          gap: "7px",
                          fontSize: "13px",
                        }}
                      >
                        {passwordRequirements.map((requirement) => (
                          <li
                            key={requirement.label}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "8px",
                              color: requirement.met ? "#16a34a" : "inherit",
                            }}
                          >
                            <span
                              aria-hidden="true"
                              style={{
                                fontWeight: 700,
                                width: "16px",
                              }}
                            >
                              {requirement.met ? "✓" : "○"}
                            </span>

                            {requirement.label}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Confirm password */}
                <div className={styles.field}>
                  <label
                    htmlFor="confirm-new-password"
                    className={styles.label}
                  >
                    Confirm new password
                  </label>

                  <div style={{ position: "relative" }}>
                    <input
                      id="confirm-new-password"
                      name="confirmPassword"
                      type={showConfirmPassword ? "text" : "password"}
                      className={styles.input}
                      style={{ paddingRight: "48px" }}
                      placeholder="Enter your new password again"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(event) =>
                        setConfirmPassword(event.target.value)
                      }
                      minLength={12}
                      required
                      disabled={isSubmitting}
                    />

                    <button
                      type="button"
                      onClick={() =>
                        setShowConfirmPassword((previous) => !previous)
                      }
                      aria-label={
                        showConfirmPassword
                          ? "Hide confirmation password"
                          : "Show confirmation password"
                      }
                      aria-pressed={showConfirmPassword}
                      disabled={isSubmitting}
                      style={{
                        position: "absolute",
                        right: "12px",
                        top: "50%",
                        transform: "translateY(-50%)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: "4px",
                        border: "none",
                        background: "transparent",
                        color: "inherit",
                        cursor: "pointer",
                      }}
                    >
                      {eyeIcon(showConfirmPassword)}
                    </button>
                  </div>

                  {confirmPassword.length > 0 && (
                    <p
                      style={{
                        fontSize: "13px",
                        marginTop: "7px",
                        color: passwordsMatch ? "#16a34a" : "#dc2626",
                      }}
                    >
                      {passwordsMatch
                        ? "✓ Passwords match"
                        : "Passwords do not match"}
                    </p>
                  )}
                </div>

                {errorMessage && (
                  <p
                    className={`${styles.feedback} ${styles.error}`}
                    role="alert"
                  >
                    {errorMessage}
                  </p>
                )}

                <button
                  type="submit"
                  className={styles.submitButton}
                  disabled={isSubmitting || !isStrongPassword || !passwordsMatch}
                >
                  {isSubmitting
                    ? "Updating password..."
                    : "Update password"}
                </button>
              </form>
            </>
          )}

          {status === "updated" && (
            <>
              <h1 className={styles.title}>Password updated</h1>

              <p className={styles.description}>
                Your password has been changed successfully. You can now
                sign in using your new password.
              </p>

              <Link href="/login" className={styles.submitButton}>
                Continue to Sign in
              </Link>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
