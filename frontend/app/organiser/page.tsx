"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

import {
  apiGet,
  API_ROUTES,
} from "@/lib/api";

import {
  getAppRole,
  getCurrentUser,
} from "@/lib/supabase";

import type { EventSummary } from "@/components/EventCard";
import SiteFooter from "@/components/SiteFooter";

import styles from "./page.module.css";

type AccessState =
  | "checking"
  | "organiser"
  | "unauthenticated"
  | "forbidden";

type EventFilter = "all" | "free" | "paid";

type PageItem = number | "...";

const EVENTS_PER_PAGE = 5;

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-RW").format(value);
}

function formatPrice(price: string | number): string {
  const amount = Number(price);

  if (!Number.isFinite(amount)) {
    return "Unavailable";
  }

  if (amount === 0) {
    return "Free";
  }

  return new Intl.NumberFormat("en-RW", {
    style: "currency",
    currency: "RWF",
    maximumFractionDigits: 0,
  }).format(amount);
}

function getPageNumbers(
  currentPage: number,
  totalPages: number
): PageItem[] {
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

export default function OrganiserDashboardPage() {
  const [access, setAccess] = useState<AccessState>("checking");
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<EventFilter>("all");
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    const controller = new AbortController();

    async function loadDashboard() {
      try {
        const user = await getCurrentUser();

        if (controller.signal.aborted) return;

        if (!user) {
          setAccess("unauthenticated");
          return;
        }

        if (getAppRole(user) !== "organiser") {
          setAccess("forbidden");
          return;
        }

        setAccess("organiser");
        setLoadingEvents(true);
        setError("");

        const result = await apiGet<EventSummary[]>(
          API_ROUTES.events,
          {
            auth: "none",
            signal: controller.signal,
          }
        );

        if (!controller.signal.aborted) {
          setEvents(result);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          console.error("Dashboard loading failed:", err);
          setError(
            "Unable to load events. Check your connection and try again."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingEvents(false);
        }
      }
    }

    void loadDashboard();

    return () => {
      controller.abort();
    };
  }, []);

  const totalCapacity = useMemo(
    () =>
      events.reduce(
        (total, event) => total + Math.max(0, Number(event.capacity) || 0),
        0
      ),
    [events]
  );

  const freeEvents = useMemo(
    () => events.filter((event) => Number(event.price) === 0).length,
    [events]
  );

  const paidEvents = events.length - freeEvents;

  const filteredEvents = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return events.filter((event) => {
      const matchesSearch = event.title
        .toLowerCase()
        .includes(normalizedSearch);

      const price = Number(event.price);

      const matchesFilter =
        filter === "all" ||
        (filter === "free" && price === 0) ||
        (filter === "paid" && price > 0);

      return matchesSearch && matchesFilter;
    });
  }, [events, search, filter]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredEvents.length / EVENTS_PER_PAGE)
  );

  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedEvents = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * EVENTS_PER_PAGE;

    return filteredEvents.slice(
      startIndex,
      startIndex + EVENTS_PER_PAGE
    );
  }, [filteredEvents, safeCurrentPage]);

  const pageNumbers = useMemo(
    () => getPageNumbers(safeCurrentPage, totalPages),
    [safeCurrentPage, totalPages]
  );

  const firstEventNumber =
    filteredEvents.length === 0
      ? 0
      : (safeCurrentPage - 1) * EVENTS_PER_PAGE + 1;

  const lastEventNumber = Math.min(
    safeCurrentPage * EVENTS_PER_PAGE,
    filteredEvents.length
  );

  if (access === "checking") {
    return (
      <>
        <div className={styles.statusPage}>
          <p>Checking organiser access...</p>
        </div>
        <SiteFooter />
      </>
    );
  }

  if (access === "unauthenticated") {
    return (
      <>
        <div className={styles.statusPage}>
          <h2>Login required</h2>
          <p>Please log in to access the organiser dashboard.</p>
          <Link href="/login" className={styles.primaryButton}>
            Go to Login
          </Link>
        </div>
        <SiteFooter />
      </>
    );
  }

  if (access === "forbidden") {
    return (
      <>
        <div className={styles.statusPage}>
          <h2>Access denied</h2>
          <p>This dashboard is only available to organisers.</p>
          <Link href="/" className={styles.primaryButton}>
            Return Home
          </Link>
        </div>
        <SiteFooter />
      </>
    );
  }

  return (
    <>
      <div className={styles.dashboard}>
        <section className={styles.welcomeSection}>
          <div>
            <p className={styles.eyebrow}>DASHBOARD OVERVIEW</p>
            <h2>Welcome to your workspace</h2>
            <p className={styles.subtitle}>
              Manage your cultural events from one place.
            </p>
          </div>

          <Link
            href="/organiser/events"
            className={styles.primaryButton}
          >
            <span aria-hidden="true">+</span>
            Manage Events
          </Link>
        </section>

        {error && (
          <div className={styles.errorMessage} role="alert">
            {error}
          </div>
        )}

        <section className={styles.statsGrid} aria-label="Event statistics">
          <article className={styles.statCard}>
            <div className={styles.statIcon}>▦</div>
            <div>
              <p>Total Events</p>
              <strong>
                {loadingEvents ? "—" : formatNumber(events.length)}
              </strong>
              <span>Events in the system</span>
            </div>
          </article>

          <article className={styles.statCard}>
            <div className={styles.statIcon}>♙</div>
            <div>
              <p>Total Capacity</p>
              <strong>
                {loadingEvents ? "—" : formatNumber(totalCapacity)}
              </strong>
              <span>Combined event capacity</span>
            </div>
          </article>

          <article className={styles.statCard}>
            <div className={styles.statIcon}>◇</div>
            <div>
              <p>Free Events</p>
              <strong>
                {loadingEvents ? "—" : formatNumber(freeEvents)}
              </strong>
              <span>Events with no ticket charge</span>
            </div>
          </article>

          <article className={styles.statCard}>
            <div className={styles.statIcon}>◆</div>
            <div>
              <p>Paid Events</p>
              <strong>
                {loadingEvents ? "—" : formatNumber(paidEvents)}
              </strong>
              <span>Events with a ticket price</span>
            </div>
          </article>
        </section>

        <section className={styles.eventsSection}>
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>YOUR WORKSPACE</p>
              <h2>Event Overview</h2>
              <p>Search and review the events in your system.</p>
            </div>

            <Link
              href="/organiser/events"
              className={styles.secondaryButton}
            >
              View All Events →
            </Link>
          </div>

          <div className={styles.toolbar}>
            <label className={styles.searchBox}>
              <span aria-hidden="true">⌕</span>
              <input
                type="search"
                placeholder="Search events by title..."
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setCurrentPage(1);
                }}
                aria-label="Search events by title"
              />
            </label>

            <div className={styles.filterGroup} aria-label="Filter events">
              <button
                type="button"
                className={filter === "all" ? styles.filterActive : ""}
                onClick={() => {
                  setCurrentPage(1);
                  setFilter("all");
                }}
                aria-pressed={filter === "all"}
              >
                All
              </button>

              <button
                type="button"
                className={filter === "free" ? styles.filterActive : ""}
                onClick={() => {
                  setCurrentPage(1);
                  setFilter("free");
                }}
                aria-pressed={filter === "free"}
              >
                Free
              </button>

              <button
                type="button"
                className={filter === "paid" ? styles.filterActive : ""}
                onClick={() => {
                  setCurrentPage(1);
                  setFilter("paid");
                }}
                aria-pressed={filter === "paid"}
              >
                Paid
              </button>
            </div>
          </div>

          {loadingEvents ? (
            <div className={styles.emptyState}>
              Loading events...
            </div>
          ) : error ? (
            <div className={styles.emptyState}>
              Event information could not be displayed.
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className={styles.emptyState}>
              <h3>
                {events.length === 0
                  ? "No events available"
                  : "No matching events"}
              </h3>
              <p>
                {events.length === 0
                  ? "Create your first event to get started."
                  : "Try another search term or filter."}
              </p>
              {events.length === 0 && (
                <Link
                  href="/organiser/events"
                  className={styles.primaryButton}
                >
                  Create an Event
                </Link>
              )}
            </div>
          ) : (
            <>
              <div className={styles.eventList}>
                {paginatedEvents.map((event) => (
                  <article className={styles.eventRow} key={event.id}>
                    <div className={styles.eventInitial}>
                      {event.title.trim().charAt(0).toUpperCase() || "E"}
                    </div>

                    <div className={styles.eventInfo}>
                      <h3>{event.title}</h3>
                      <p>
                        Capacity: {formatNumber(Number(event.capacity) || 0)}
                      </p>
                    </div>

                    <div className={styles.eventPrice}>
                      <span>Ticket price</span>
                      <strong>{formatPrice(event.price)}</strong>
                    </div>

                    <Link
                      href="/organiser/events"
                      className={styles.manageLink}
                      aria-label={`Manage ${event.title}`}
                    >
                      Manage →
                    </Link>
                  </article>
                ))}
              </div>

              {totalPages > 1 && (
                <nav
                  className={styles.pagination}
                  aria-label="Event list pagination"
                >
                  <p className={styles.paginationInfo} aria-live="polite">
                    Showing {formatNumber(firstEventNumber)}–
                    {formatNumber(lastEventNumber)} of{" "}
                    {formatNumber(filteredEvents.length)} events
                  </p>

                  <div className={styles.paginationControls}>
                    <button
                      type="button"
                      className={styles.pageButton}
                      onClick={() =>
                        setCurrentPage((page) => Math.max(1, page - 1))
                      }
                      disabled={safeCurrentPage === 1}
                      aria-label="Go to previous page"
                    >
                      Previous
                    </button>

                    {pageNumbers.map((page, index) =>
                      page === "..." ? (
                        <span
                          key={`ellipsis-${index}`}
                          className={styles.pageEllipsis}
                          aria-hidden="true"
                        >
                          ...
                        </span>
                      ) : (
                        <button
                          key={page}
                          type="button"
                          className={`${styles.pageButton} ${
                            safeCurrentPage === page ? styles.pageActive : ""
                          }`}
                          onClick={() => setCurrentPage(page)}
                          aria-label={`Go to page ${page}`}
                          aria-current={
                            safeCurrentPage === page ? "page" : undefined
                          }
                        >
                          {page}
                        </button>
                      )
                    )}

                    <button
                      type="button"
                      className={styles.pageButton}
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
      </div>

      <SiteFooter />
    </>
  );
}