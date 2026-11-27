"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";

import styles from "./AuthForm.module.css";

import {
  resetPasswordForEmail,
  signInWithEmail,
  signUpWithEmail,
} from "@/lib/supabase";

export type AuthMode = "login" | "signup";
export type AuthVariant = "page" | "modal";

interface AuthFormProps {
  mode: AuthMode;
  variant?: AuthVariant;
  onModeChange?: (mode: AuthMode) => void;
  onAuthenticated?: () => void;
  showModeSwitch?: boolean;
}

export default function AuthForm({
  mode,
  variant = "page",
  onModeChange,
  onAuthenticated,
  showModeSwitch = true,
}: AuthFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isForgotPassword, setIsForgotPassword] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const isSignup = mode === "signup";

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

  function clearMessages() {
    setErrorMessage(null);
    setSuccessMessage(null);
  }

  function togglePasswordVisibility(field: "password" | "confirm") {
    if (field === "password") {
      setShowPassword((previous) => !previous);
    } else {
      setShowConfirmPassword((previous) => !previous);
    }
  }

  function renderEyeIcon(visible: boolean) {
    return (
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
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    clearMessages();

    if (isSubmitting) {
      return;
    }

    // Password recovery
    if (isForgotPassword) {
      setIsSubmitting(true);

      try {
        const { error } = await resetPasswordForEmail(email);

        if (error) {
          throw error;
        }

        setSuccessMessage(
          "If this email is registered, you'll receive a reset link shortly. Check your email inbox."
        );
      } catch (error: unknown) {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "The password reset request could not be completed. Please try again."
        );
      } finally {
        setIsSubmitting(false);
      }

      return;
    }

    // Signup validation
    if (isSignup) {
      if (!isStrongPassword) {
        setErrorMessage(
          "Please meet all the password requirements before creating your account."
        );
        return;
      }

      if (password !== confirmPassword) {
        setErrorMessage("The passwords do not match.");
        return;
      }
    }

    setIsSubmitting(true);

    try {
      // Login
      if (mode === "login") {
        const { error } = await signInWithEmail(email, password);

        if (error) {
          throw error;
        }

        onAuthenticated?.();
        return;
      }

      // Signup
      const { data, error } = await signUpWithEmail(email, password);

      if (error) {
        throw error;
      }

      if (data.session) {
        onAuthenticated?.();
        return;
      }

      setSuccessMessage(
        "Your registration was accepted. Check your email for verification instructions before signing in."
      );

      setPassword("");
      setConfirmPassword("");
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "The authentication request could not be completed. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleModeChange(nextMode: AuthMode) {
    if (isSubmitting || !onModeChange) {
      return;
    }

    clearMessages();
    setIsForgotPassword(false);
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
    setShowConfirmPassword(false);

    onModeChange(nextMode);
  }

  function handleForgotPassword() {
    if (isSubmitting) {
      return;
    }

    clearMessages();
    setIsForgotPassword(true);
    setPassword("");
    setConfirmPassword("");
  }

  function handleBackToLogin() {
    if (isSubmitting) {
      return;
    }

    clearMessages();
    setIsForgotPassword(false);
  }

  return (
    <section
      className={
        variant === "page"
          ? styles.card
          : styles.modalContent
      }
    >
      <p className={styles.eyebrow}>
        {isForgotPassword
          ? "Account recovery"
          : isSignup
            ? "Join the community"
            : "Welcome back"}
      </p>

      <h1 className={styles.title}>
        {isForgotPassword
          ? "Reset your password"
          : isSignup
            ? "Create your account"
            : "Sign in to your account"}
      </h1>

      <p className={styles.description}>
        {isForgotPassword
          ? "Enter the email address associated with your account. We will send you instructions to reset your password."
          : isSignup
            ? "Register to explore cultural events and purchase tickets."
            : "Access cultural events and manage your ticketing activities."}
      </p>

      <form className={styles.form} onSubmit={handleSubmit}>
        {/* Email */}
        <div className={styles.field}>
          <label
            htmlFor={
              isForgotPassword
                ? "forgot-password-email"
                : `${mode}-email`
            }
            className={styles.label}
          >
            Email address
          </label>

          <input
            id={
              isForgotPassword
                ? "forgot-password-email"
                : `${mode}-email`
            }
            name="email"
            type="email"
            className={styles.input}
            placeholder="Enter your email address"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            disabled={isSubmitting}
          />
        </div>

        {/* Password */}
        {!isForgotPassword && (
          <div className={styles.field}>
            <label
              htmlFor={`${mode}-password`}
              className={styles.label}
            >
              Password
            </label>

            <div style={{ position: "relative" }}>
              <input
                id={`${mode}-password`}
                name="password"
                type={showPassword ? "text" : "password"}
                className={styles.input}
                style={{ paddingRight: "48px" }}
                placeholder={
                  isSignup
                    ? "Create a password"
                    : "Enter your password"
                }
                autoComplete={
                  isSignup ? "new-password" : "current-password"
                }
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={isSignup ? 12 : undefined}
                required
                disabled={isSubmitting}
              />

              <button
                type="button"
                onClick={() => togglePasswordVisibility("password")}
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
                  color: "#245c4a",
                  cursor: "pointer",
                }}
              >
                {renderEyeIcon(showPassword)}
              </button>
            </div>

            {/* Signup password strength */}
            {isSignup && password.length > 0 && (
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
                  <span style={{ color: "#172033", fontWeight: 600 }}>
                    Password strength
                  </span>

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
                    color: "#172033",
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
                        color: requirement.met ? "#16a34a" : "#697386",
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
        )}

        {/* Confirm password */}
        {isSignup && !isForgotPassword && (
          <div className={styles.field}>
            <label
              htmlFor="signup-confirm-password"
              className={styles.label}
            >
              Confirm password
            </label>

            <div style={{ position: "relative" }}>
              <input
                id="signup-confirm-password"
                name="confirmPassword"
                type={showConfirmPassword ? "text" : "password"}
                className={styles.input}
                style={{ paddingRight: "48px" }}
                placeholder="Enter your password again"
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
                onClick={() => togglePasswordVisibility("confirm")}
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
                  color: "#245c4a",
                  cursor: "pointer",
                }}
              >
                {renderEyeIcon(showConfirmPassword)}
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
        )}

        {/* Role information */}
        {isSignup && !isForgotPassword && (
          <p className={`${styles.feedback} ${styles.success}`}>
            New accounts are registered as attendees. Organiser access is
            assigned separately by an administrator.
          </p>
        )}

        {/* Error */}
        {errorMessage && (
          <p
            className={`${styles.feedback} ${styles.error}`}
            role="alert"
          >
            {errorMessage}
          </p>
        )}

        {/* Success */}
        {successMessage && (
          <p
            className={`${styles.feedback} ${styles.success}`}
            role="status"
          >
            {successMessage}
          </p>
        )}

        <button
          type="submit"
          className={styles.submitButton}
          disabled={
            isSubmitting ||
            (isSignup &&
              !isForgotPassword &&
              (!isStrongPassword || !passwordsMatch))
          }
        >
          {isSubmitting
            ? isForgotPassword
              ? "Sending instructions..."
              : isSignup
                ? "Creating account..."
                : "Signing in..."
            : isForgotPassword
              ? "Send reset link"
              : isSignup
                ? "Create account"
                : "Sign in"}
        </button>
      </form>

      {/* Forgot password / Back to login */}
      {isForgotPassword ? (
        <div className={styles.formFooter}>
          Remember your password?{" "}
          <button
            type="button"
            className={styles.modeSwitch}
            onClick={handleBackToLogin}
            disabled={isSubmitting}
          >
            Back to Sign in
          </button>
        </div>
      ) : (
        <>
          {!isSignup && (
            <div className={styles.formFooter}>
              <button
                type="button"
                className={styles.modeSwitch}
                onClick={handleForgotPassword}
                disabled={isSubmitting}
              >
                Forgot Password?
              </button>
            </div>
          )}

          {showModeSwitch && (
            <div className={styles.formFooter}>
              {isSignup
                ? "Already have an account? "
                : "Don't have an account? "}

              {onModeChange ? (
                <button
                  type="button"
                  className={styles.modeSwitch}
                  onClick={() =>
                    handleModeChange(isSignup ? "login" : "signup")
                  }
                  disabled={isSubmitting}
                >
                  {isSignup ? "Sign in" : "Create an account"}
                </button>
              ) : (
                <Link
                  href={isSignup ? "/login" : "/signup"}
                  className={styles.link}
                >
                  {isSignup ? "Sign in" : "Create an account"}
                </Link>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}