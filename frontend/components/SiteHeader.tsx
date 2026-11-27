"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { User } from "@supabase/supabase-js";

import AuthModal from "@/components/AuthModal";
import ProfileMenu from "@/components/ProfileMenu";
import type { AuthMode } from "@/components/AuthForm";

import {
  getAppRole,
  getCurrentSession,
  signOutCurrentUser,
  subscribeToAuthChanges,
} from "@/lib/supabase";

import styles from "./SiteHeader.module.css";

export default function SiteHeader() {
  const pathname = usePathname();

  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<AuthMode>("login");
  const [authError, setAuthError] = useState<string | null>(null);
  const [navigationPath, setNavigationPath] = useState<string | null>(null);
  const navigationOpen = navigationPath === pathname;

  const openLogin = useCallback(() => {
    setModalMode("login");
    setModalOpen(true);
  }, []);

  const openSignup = useCallback(() => {
    setModalMode("signup");
    setModalOpen(true);
  }, []);

  const closeModal = useCallback(() => {
    setModalOpen(false);
  }, []);

  const closeNavigation = useCallback(() => {
    setNavigationPath(null);
  }, []);

  useEffect(() => {
    let active = true;

    const subscription = subscribeToAuthChanges(
      (_event, session) => {
        setUser(session?.user ?? null);
        setIsLoading(false);
        setAuthError(null);
      }
    );

    void getCurrentSession()
      .then((session) => {
        if (!active) {
          return;
        }

        setUser(session?.user ?? null);
        setIsLoading(false);
      })
      .catch(() => {
        if (!active) {
          return;
        }

        setUser(null);
        setIsLoading(false);
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  // Close the navigation drawer when the Escape key is pressed.
  useEffect(() => {
    if (!navigationOpen) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        closeNavigation();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [navigationOpen, closeNavigation]);

  const handleSignOut = async () => {
    setIsSigningOut(true);
    setAuthError(null);

    try {
      const { error } = await signOutCurrentUser();

      if (error) {
        throw error;
      }

      setUser(null);
      setModalOpen(false);
      closeNavigation();
    } catch (error: unknown) {
      setAuthError(
        error instanceof Error
          ? error.message
          : "Unable to sign out. Please try again."
      );
    } finally {
      setIsSigningOut(false);
    }
  };

  const role = getAppRole(user);

  const isCurrentPage = (href: string) => {
    if (href === "/#events") {
      return pathname === "/";
    }

    if (href === "/tickets") {
      return pathname === "/tickets" ||
        pathname.startsWith("/tickets/");
    }

    return pathname === href;
  };

  return (
    <>
      <header className={styles.header}>
        <div className={styles.container}>
          <Link
            href="/"
            className={styles.brand}
            aria-label="Cultural Events home"
          >
            <span className={styles.brandMark}>CE</span>
            <span className={styles.brandText}>
              Cultural Events
            </span>
          </Link>

          <div className={styles.navigation}>
            {pathname !== "/" && (
              <button
                type="button"
                className={styles.menuButton}
                onClick={() => setNavigationPath(pathname)}
                aria-label="Open navigation menu"
                aria-expanded={navigationOpen}
                aria-controls="site-navigation-drawer"
              >
                <span />
                <span />
                <span />
              </button>
            )}

            {isLoading ? (
              <span className={styles.sessionStatus}>
                Checking session...
              </span>
            ) : user ? (
              <div className={styles.accountArea}>
                <ProfileMenu
                  user={user}
                  onUserUpdated={setUser}
                />

                <button
                  type="button"
                  className={styles.logoutButton}
                  onClick={handleSignOut}
                  disabled={isSigningOut}
                >
                  {isSigningOut
                    ? "Signing out..."
                    : "Sign out"}
                </button>
              </div>
            ) : (
              <div className={styles.authActions}>
                <button
                  type="button"
                  className={styles.signInButton}
                  onClick={openLogin}
                >
                  Sign in
                </button>

                <button
                  type="button"
                  className={styles.getStartedButton}
                  onClick={openSignup}
                >
                  Get started
                </button>
              </div>
            )}
          </div>
        </div>

        {authError && (
          <p
            className={styles.authError}
            role="alert"
          >
            {authError}
          </p>
        )}
      </header>

      {/* Navigation backdrop */}
      {navigationOpen && (
        <button
          type="button"
          className={styles.navigationOverlay}
          onClick={closeNavigation}
          aria-label="Close navigation menu"
        />
      )}

      {/* Sidebar navigation drawer */}
      <aside
        id="site-navigation-drawer"
        className={`${styles.sidebar} ${
          navigationOpen ? styles.sidebarOpen : ""
        }`}
        aria-label="Site navigation"
        aria-hidden={!navigationOpen}
        inert={!navigationOpen}
      >
        <div className={styles.sidebarHeader}>
          <Link
            href="/"
            className={styles.sidebarBrand}
            onClick={closeNavigation}
          >
            <span className={styles.brandMark}>CE</span>
            <span className={styles.brandText}>
              Cultural Events
            </span>
          </Link>

          <button
            type="button"
            className={styles.closeButton}
            onClick={closeNavigation}
            aria-label="Close navigation menu"
          >
            &times;
          </button>
        </div>

        <nav className={styles.sidebarNav}>
          <p className={styles.navSectionLabel}>
            DISCOVER
          </p>

          {!isCurrentPage("/#events") && (
            <Link
              href="/#events"
              className={styles.drawerLink}
              onClick={closeNavigation}
            >
              <span className={styles.navIcon}>⌕</span>
              <span>Explore Events</span>
            </Link>
          )}

          {!isLoading && user && role === "attendee" && (
            <>
              <p className={styles.navSectionLabel}>
                MY ACCOUNT
              </p>

              {!isCurrentPage("/account/settings") && (
                <Link
                  href="/account/settings"
                  className={styles.drawerLink}
                  onClick={closeNavigation}
                >
                  <span className={styles.navIcon}>⚙</span>
                  <span>My Account</span>
                </Link>
              )}

              {!isCurrentPage("/tickets") && (
                <Link
                  href="/tickets"
                  className={styles.drawerLink}
                  onClick={closeNavigation}
                >
                  <span className={styles.navIcon}>▤</span>
                  <span>My Tickets</span>
                </Link>
              )}
            </>
          )}

          {!isLoading && user && role === "organiser" && (
            <>
              <p className={styles.navSectionLabel}>
                ORGANISER WORKSPACE
              </p>

              {!isCurrentPage("/organiser") && (
                <Link
                  href="/organiser"
                  className={styles.drawerLink}
                  onClick={closeNavigation}
                >
                  <span className={styles.navIcon}>▦</span>
                  <span>Dashboard</span>
                </Link>
              )}

              {!isCurrentPage("/organiser/events") && (
                <Link
                  href="/organiser/events"
                  className={styles.drawerLink}
                  onClick={closeNavigation}
                >
                  <span className={styles.navIcon}>▤</span>
                  <span>Manage Events</span>
                </Link>
              )}

              {!isCurrentPage("/scan") && (
                <Link
                  href="/scan"
                  className={styles.drawerLink}
                  onClick={closeNavigation}
                >
                  <span className={styles.navIcon}>⌗</span>
                  <span>Gate Scanner</span>
                </Link>
              )}
            </>
          )}

          {isLoading && (
            <p className={styles.sessionStatus}>
              Checking account permissions...
            </p>
          )}
        </nav>

        <div className={styles.sidebarFooter}>
          <span className={styles.sidebarFooterMark}>CE</span>
          <div>
            <p>Cultural Events</p>
            <span>Discover. Celebrate. Connect.</span>
          </div>
        </div>
      </aside>

      {modalOpen && (
        <AuthModal
          key={modalMode}
          isOpen={modalOpen}
          initialMode={modalMode}
          onClose={closeModal}
        />
      )}
    </>
  );
}