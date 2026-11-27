"use client";

import { useEffect, useState, type MouseEvent } from "react";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";

import styles from "./page.module.css";

import AuthModal from "@/components/AuthModal";
import type { AuthMode } from "@/components/AuthForm";
import EventCard, {
  type EventSummary,
} from "@/components/EventCard";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

import {
  API_ROUTES,
  ApiError,
  apiGet,
} from "@/lib/api";
import {
  getCurrentSession,
  subscribeToAuthChanges,
} from "@/lib/supabase";

const EVENTS_PER_PAGE = 6;

type PaginationItem = number | "...";

/**
 * Creates compact pagination items when there are many pages.
 */
function getPaginationItems(
  totalPages: number,
  currentPage: number
): PaginationItem[] {
  if (totalPages <= 5) {
    return Array.from(
      { length: totalPages },
      (_, index) => index + 1
    );
  }

  if (currentPage <= 3) {
    return [1, 2, 3, 4, "...", totalPages];
  }

  if (currentPage >= totalPages - 2) {
    return [
      1,
      "...",
      totalPages - 3,
      totalPages - 2,
      totalPages - 1,
      totalPages,
    ];
  }

  return [
    1,
    "...",
    currentPage - 1,
    currentPage,
    currentPage + 1,
    "...",
    totalPages,
  ];
}

/**
 * Retrieves events from the Django API.
 *
 * This function only returns data.
 * It does not modify React component state.
 */
async function fetchEvents(
  signal?: AbortSignal
): Promise<EventSummary[]> {
  const result = await apiGet<EventSummary[]>(
    API_ROUTES.events,
    {
      auth: "none",
      signal,
    }
  );

  if (!Array.isArray(result)) {
    throw new Error(
      "The events API returned an unexpected response."
    );
  }

  return result;
}

/**
 * Converts API and network errors into user-readable messages.
 */
function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "An unexpected error occurred while loading events.";
}

/**
 * Loading placeholder displayed while events are retrieved.
 */
function EventSkeleton() {
  return (
    <div
      className={styles.skeletonCard}
      aria-hidden="true"
    >
      <div
        className={`${styles.skeletonLine} ${styles.skeletonShort}`}
      />

      <div
        className={`${styles.skeletonLine} ${styles.skeletonMedium}`}
      />

      <div
        className={`${styles.skeletonLine} ${styles.skeletonLong}`}
      />

      <div
        className={`${styles.skeletonLine} ${styles.skeletonLong}`}
      />
    </div>
  );
}

export default function Home() {
  const [events, setEvents] = useState<EventSummary[]>([]);

  const [isLoading, setIsLoading] = useState(true);

  const [errorMessage, setErrorMessage] = useState<string | null>(
    null
  );

  const [currentPage, setCurrentPage] = useState(1);

  const [searchQuery, setSearchQuery] = useState("");

  const [user, setUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] =
    useState<AuthMode>("signup");

  /**
   * Tracks the current Supabase authentication session.
   */
  useEffect(() => {
    let active = true;

    const subscription = subscribeToAuthChanges(
      (_event, session) => {
        setUser(session?.user ?? null);
        setIsAuthLoading(false);

        if (session?.user) {
          setAuthModalOpen(false);
        }
      }
    );

    void getCurrentSession()
      .then((session) => {
        if (!active) {
          return;
        }

        setUser(session?.user ?? null);
        setIsAuthLoading(false);
      })
      .catch(() => {
        if (!active) {
          return;
        }

        setUser(null);
        setIsAuthLoading(false);
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const openSignupModal = () => {
    setAuthModalMode("signup");
    setAuthModalOpen(true);
  };

  const closeAuthModal = () => {
    setAuthModalOpen(false);
  };

  /**
   * Smoothly scrolls down to the events section when Explore events is clicked.
   */
  const handleExploreEventsClick = (
    event: MouseEvent<HTMLAnchorElement>
  ) => {
    const eventsElement = document.getElementById("events");

    if (!eventsElement) {
      return;
    }

    event.preventDefault();

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    eventsElement.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "start",
    });
  };

  /**
   * Initial event loading.
   */
  useEffect(() => {
    const controller = new AbortController();

    void fetchEvents(controller.signal)
      .then((loadedEvents) => {
        if (controller.signal.aborted) {
          return;
        }

        setEvents(loadedEvents);
        setCurrentPage(1);
        setErrorMessage(null);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }

        setEvents([]);
        setErrorMessage(getErrorMessage(error));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, []);

  /**
   * Reloads events when the user selects Try Again.
   */
  const handleRetry = async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const loadedEvents = await fetchEvents();

      setEvents(loadedEvents);
      setCurrentPage(1);
    } catch (error: unknown) {
      setEvents([]);
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Filters events by title.
   * Search is case-insensitive and ignores surrounding spaces.
   */
  const filteredEvents = events.filter((event) =>
    event.title
      .toLowerCase()
      .includes(searchQuery.trim().toLowerCase())
  );

  /**
   * Pagination calculations.
   */
  const totalPages = Math.ceil(
    filteredEvents.length / EVENTS_PER_PAGE
  );

  const safeCurrentPage = Math.min(
    currentPage,
    Math.max(totalPages, 1)
  );

  const startIndex =
    (safeCurrentPage - 1) * EVENTS_PER_PAGE;

  const endIndex = Math.min(
    startIndex + EVENTS_PER_PAGE,
    filteredEvents.length
  );

  const visibleEvents = filteredEvents.slice(
    startIndex,
    endIndex
  );

  const paginationItems = getPaginationItems(
    totalPages,
    safeCurrentPage
  );

  return (
    <main className={styles.page}>
      <div className={styles.container}>

        {/* Application header */}
        <SiteHeader />

        <AuthModal
          isOpen={authModalOpen}
          initialMode={authModalMode}
          onClose={closeAuthModal}
        />

        {/* Hero section */}
        <section className={styles.hero}>
          <div className={styles.heroContent}>
            <p className={styles.heroEyebrow}>
              Culture · Community · Experience
            </p>

            <h1 className={styles.heroTitle}>
              Discover Rwanda&apos;s cultural experiences.
            </h1>

            <p className={styles.heroDescription}>
              Explore cultural events, celebrate local traditions,
              and discover experiences that bring communities
              together.
            </p>

            <div className={styles.heroActions}>
              <Link
                href="#events"
                className={styles.heroPrimary}
                onClick={handleExploreEventsClick}
              >
                Explore events
              </Link>

              {!isAuthLoading && !user && (
                <button
                  type="button"
                  className={styles.heroSecondary}
                  onClick={openSignupModal}
                >
                  Create an account
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Events list section */}
        <section
          id="events"
          className={styles.eventsSection}
          aria-labelledby="events-heading"
        >
          <div className={styles.sectionHeader}>
            <div>
              <p className={styles.sectionEyebrow}>
                Find your next experience
              </p>

              <h2
                id="events-heading"
                className={styles.sectionTitle}
              >
                Explore cultural events
              </h2>

              <p className={styles.sectionDescription}>
                Browse the events currently available on the
                platform.
              </p>
            </div>

            <p
              className={styles.eventCount}
              aria-live="polite"
            >
              {isLoading
                ? "Loading events..."
                : `${events.length} ${
                    events.length === 1 ? "event" : "events"
                  } found`}
            </p>
          </div>

          {/* Event search */}
          {!isLoading && !errorMessage && events.length > 0 && (
            <div className={styles.searchContainer}>
              <div className={styles.searchInputWrapper}>
                <span className={styles.searchIcon} aria-hidden="true">
                  ⌕
                </span>

                <input
                  type="search"
                  className={styles.searchInput}
                  placeholder="Search events by title..."
                  aria-label="Search events by title"
                  value={searchQuery}
                  onChange={(event) => {
                    setSearchQuery(event.target.value);
                    setCurrentPage(1);
                  }}
                />

                {searchQuery && (
                  <button
                    type="button"
                    className={styles.clearSearch}
                    onClick={() => {
                      setSearchQuery("");
                      setCurrentPage(1);
                    }}
                    aria-label="Clear search"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Loading state */}
          {isLoading && (
            <div
              className={styles.eventGrid}
              aria-label="Loading events"
              aria-busy="true"
            >
              <EventSkeleton />
              <EventSkeleton />
              <EventSkeleton />
            </div>
          )}

          {/* Error state */}
          {!isLoading && errorMessage && (
            <div
              className={styles.statusPanel}
              role="alert"
            >
              <h3 className={styles.statusTitle}>
                Unable to load events
              </h3>

              <p className={styles.errorMessage}>
                {errorMessage}
              </p>

              <p className={styles.statusDescription}>
                Check your connection and make sure the Django
                backend is running, then try again.
              </p>

              <button
                type="button"
                className={styles.retryButton}
                onClick={handleRetry}
              >
                Try again
              </button>
            </div>
          )}

          {/* Empty state */}
          {!isLoading &&
            !errorMessage &&
            events.length === 0 && (
              <div className={styles.statusPanel}>
                <h3 className={styles.statusTitle}>
                  No events available
                </h3>

                <p className={styles.statusDescription}>
                  There are currently no events to display.
                  Please check again later.
                </p>
              </div>
            )}

          {/* No search results */}
          {!isLoading &&
            !errorMessage &&
            events.length > 0 &&
            filteredEvents.length === 0 && (
              <div className={styles.statusPanel}>
                <h3 className={styles.statusTitle}>
                  No matching events found
                </h3>

                <p className={styles.statusDescription}>
                  No events match &quot;{searchQuery}&quot;. Try another event title.
                </p>

                <button
                  type="button"
                  className={styles.retryButton}
                  onClick={() => setSearchQuery("")}
                >
                  Clear search
                </button>
              </div>
            )}

          {/* Successful events response */}
          {!isLoading &&
            !errorMessage &&
            filteredEvents.length > 0 && (
              <>
                <div className={styles.eventGrid}>
                  {visibleEvents.map((event) => (
                    <EventCard
                      key={event.id}
                      event={event}
                    />
                  ))}
                </div>

                {/* Events pagination */}
                {totalPages > 1 && (
                  <nav
                    className={styles.pagination}
                    aria-label="Events pagination"
                  >
                    <p className={styles.paginationInfo}>
                      Showing{" "}
                      <strong>{startIndex + 1}</strong>
                      {" - "}
                      <strong>{endIndex}</strong>
                      {" of "}
                      <strong>{filteredEvents.length}</strong>
                      {" events"}
                    </p>

                    <div className={styles.paginationControls}>
                      <button
                        type="button"
                        className={styles.paginationNavButton}
                        onClick={() =>
                          setCurrentPage((page) =>
                            Math.max(1, page - 1)
                          )
                        }
                        disabled={safeCurrentPage === 1}
                        aria-label="Go to previous page"
                      >
                        Previous
                      </button>

                      {paginationItems.map((item, index) => {
                        if (item === "...") {
                          return (
                            <span
                              className={styles.paginationEllipsis}
                              key={`ellipsis-${index}`}
                              aria-hidden="true"
                            >
                              ...
                            </span>
                          );
                        }

                        return (
                          <button
                            type="button"
                            key={item}
                            className={`${styles.pageButton} ${
                              safeCurrentPage === item
                                ? styles.activePage
                                : ""
                            }`}
                            onClick={() => setCurrentPage(item)}
                            aria-label={`Go to page ${item}`}
                            aria-current={
                              safeCurrentPage === item
                                ? "page"
                                : undefined
                            }
                          >
                            {item}
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        className={styles.paginationNavButton}
                        onClick={() =>
                          setCurrentPage((page) =>
                            Math.min(totalPages, page + 1)
                          )
                        }
                        disabled={safeCurrentPage === totalPages}
                        aria-label="Go to next page"
                      >
                        Next
                      </button>
                    </div>
                  </nav>
                )}
              </>
            )}
        </section>

        {/* Shared application footer */}
        <SiteFooter />

      </div>
    </main>
  );
}