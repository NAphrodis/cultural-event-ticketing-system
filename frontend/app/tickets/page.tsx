"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";

import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import type { EventSummary } from "@/components/EventCard";

import { getEventImage } from "@/lib/event-images";
import type { TicketRecord } from "@/lib/tickets";

import {
  API_ROUTES,
  ApiError,
  apiGet,
} from "@/lib/api";

import styles from "./page.module.css";

interface TicketsData {
  tickets: TicketRecord[];
  events: EventSummary[];
}

const TICKETS_PER_PAGE = 6;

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
 * Validates ticket records returned by the Django API.
 */
function isTicketRecord(value: unknown): value is TicketRecord {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const ticket = value as Record<string, unknown>;

  return (
    typeof ticket.id === "string" &&
    typeof ticket.event_id === "string" &&
    typeof ticket.buyer_id === "string" &&
    typeof ticket.code === "string" &&
    typeof ticket.scanned === "boolean" &&
    (ticket.status === "ACTIVE" ||
      ticket.status === "CANCELLED") &&
    (ticket.cancelled_at === null ||
      typeof ticket.cancelled_at === "string")
  );
}

/**
 * Retrieves the authenticated user's tickets and public event details.
 *
 * Cancelled tickets are retained in the database but excluded
 * from the attendee's My Tickets list.
 */
async function fetchMyTickets(
  signal?: AbortSignal
): Promise<TicketsData> {
  const [tickets, events] = await Promise.all([
    apiGet<unknown>(
      API_ROUTES.tickets,
      {
        auth: "required",
        signal,
      }
    ),

    apiGet<EventSummary[]>(
      API_ROUTES.events,
      {
        auth: "none",
        signal,
      }
    ).catch(() => [] as EventSummary[]),
  ]);

  if (
    !Array.isArray(tickets) ||
    !tickets.every(isTicketRecord)
  ) {
    throw new Error(
      "The server returned an unexpected tickets response."
    );
  }

  return {
    tickets: tickets.filter(
      (ticket) => ticket.status === "ACTIVE"
    ),
    events: Array.isArray(events) ? events : [],
  };
}

/**
 * Loading placeholder.
 */
function TicketSkeleton() {
  return (
    <div className={styles.skeletonCard} aria-hidden="true">
      <div className={styles.skeletonImage} />

      <div className={styles.skeletonContent}>
        <div className={styles.skeletonLine} />
        <div className={styles.skeletonLine} />
        <div className={styles.skeletonLine} />
      </div>
    </div>
  );
}

export default function MyTicketsPage() {
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [errorMessage, setErrorMessage] = useState<string | null>(
    null
  );

  const [requiresLogin, setRequiresLogin] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  /**
   * Initial ticket loading.
   */
  useEffect(() => {
    const controller = new AbortController();

    void fetchMyTickets(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) {
          return;
        }

        setTickets(result.tickets);
        setEvents(result.events);
        setCurrentPage(1);
        setErrorMessage(null);
        setRequiresLogin(false);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }

        if (
          error instanceof ApiError &&
          error.status === 401
        ) {
          setRequiresLogin(true);
        } else {
          setRequiresLogin(false);
        }

        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Unable to retrieve your tickets."
        );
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
   * Reloads tickets after a failed request.
   */
  const handleRetry = async () => {
    const controller = new AbortController();

    setIsLoading(true);
    setErrorMessage(null);
    setRequiresLogin(false);

    try {
      const result = await fetchMyTickets(controller.signal);

      setTickets(result.tickets);
      setEvents(result.events);
      setCurrentPage(1);
    } catch (error: unknown) {
      if (
        error instanceof ApiError &&
        error.status === 401
      ) {
        setRequiresLogin(true);
      }

      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to retrieve your tickets."
      );
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Pagination calculations.
   *
   * Pagination uses only active tickets because cancelled
   * tickets have already been filtered out.
   */
  const totalPages = Math.ceil(
    tickets.length / TICKETS_PER_PAGE
  );

  const safeCurrentPage = Math.min(
    currentPage,
    Math.max(totalPages, 1)
  );

  const startIndex =
    (safeCurrentPage - 1) * TICKETS_PER_PAGE;

  const endIndex = Math.min(
    startIndex + TICKETS_PER_PAGE,
    tickets.length
  );

  const visibleTickets = tickets.slice(
    startIndex,
    endIndex
  );

  const paginationItems = getPaginationItems(
    totalPages,
    safeCurrentPage
  );

  /**
   * Creates a lookup between event IDs and event records.
   */
  const eventLookup = new Map(
    events.map((event) => [event.id, event])
  );

  return (
    <>
      <SiteHeader />

      <main className={styles.page}>
        <div className={styles.container}>
          {/* Page heading */}
          <header className={styles.pageHeading}>
            <p className={styles.eyebrow}>
              Your account
            </p>

            <h1 className={styles.title}>
              My Tickets
            </h1>

            <p className={styles.description}>
              View and manage the tickets you have purchased
              for cultural events.
            </p>
          </header>

          {/* Active ticket count */}
          {!isLoading && !errorMessage && (
            <div className={styles.summary}>
              <strong>{tickets.length}</strong>

              <span>
                {tickets.length === 1
                  ? "Active ticket"
                  : "Active tickets"}
              </span>
            </div>
          )}

          {/* Loading state */}
          {isLoading && (
            <div
              className={styles.ticketGrid}
              aria-label="Loading tickets"
              aria-busy="true"
            >
              <TicketSkeleton />
              <TicketSkeleton />
              <TicketSkeleton />
            </div>
          )}

          {/* Error state */}
          {!isLoading && errorMessage && (
            <div className={styles.statusPanel} role="alert">
              <h2 className={styles.statusTitle}>
                Unable to load your tickets
              </h2>

              <p className={styles.statusDescription}>
                {errorMessage}
              </p>

              {requiresLogin ? (
                <Link
                  href="/login"
                  className={styles.primaryButton}
                >
                  Log in to continue
                </Link>
              ) : (
                <button
                  type="button"
                  className={styles.primaryButton}
                  onClick={handleRetry}
                >
                  Try again
                </button>
              )}
            </div>
          )}

          {/* Empty state */}
          {!isLoading &&
            !errorMessage &&
            tickets.length === 0 && (
              <div className={styles.statusPanel}>
                <div className={styles.emptyIcon}>
                  <span aria-hidden="true">🎟</span>
                </div>

                <h2 className={styles.statusTitle}>
                  No active tickets
                </h2>

                <p className={styles.statusDescription}>
                  You currently have no active tickets.
                  Explore available cultural events and
                  find your next experience.
                </p>

                <Link
                  href="/#events"
                  className={styles.primaryButton}
                >
                  Explore events
                </Link>
              </div>
            )}

          {/* Active tickets */}
          {!isLoading &&
            !errorMessage &&
            tickets.length > 0 && (
              <>
                <div className={styles.ticketGrid}>
                  {visibleTickets.map((ticket) => {
                    const event = eventLookup.get(ticket.event_id);
                    const image = getEventImage(ticket.event_id);

                    const statusLabel = ticket.scanned
                      ? "Scanned"
                      : "Active";

                    const statusClass = ticket.scanned
                      ? styles.usedStatus
                      : styles.availableStatus;

                    return (
                      <article
                        className={styles.ticketCard}
                        key={ticket.id}
                      >
                        {/* Event image */}
                        <div className={styles.imageFrame}>
                          <Image
                            src={image.src}
                            alt={image.alt}
                            fill
                            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                            className={styles.eventImage}
                          />

                          <span className={styles.imageBadge}>
                            Cultural event
                          </span>
                        </div>

                        {/* Ticket information */}
                        <div className={styles.cardContent}>
                          <div className={styles.cardTop}>
                            <span className={styles.ticketLabel}>
                              Event ticket
                            </span>

                            <span className={statusClass}>
                              {statusLabel}
                            </span>
                          </div>

                          <h2 className={styles.eventTitle}>
                            {event?.title ?? "Cultural event"}
                          </h2>

                          <p className={styles.ticketCode}>
                            Ticket code
                            <strong>{ticket.code}</strong>
                          </p>

                          <div className={styles.cardBottom}>
                            <span className={styles.ticketReference}>
                              ID: {ticket.id.slice(0, 8)}
                            </span>

                            <Link
                              href={`/tickets/${encodeURIComponent(ticket.id)}`}
                              className={styles.viewButton}
                              aria-label={`View ticket for ${
                                event?.title ?? "cultural event"
                              }`}
                            >
                              View ticket
                              <span aria-hidden="true">→</span>
                            </Link>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <nav
                    className={styles.pagination}
                    aria-label="Tickets pagination"
                  >
                    <p className={styles.paginationInfo}>
                      Showing{" "}
                      <strong>{startIndex + 1}</strong>
                      {" - "}
                      <strong>{endIndex}</strong>
                      {" of "}
                      <strong>{tickets.length}</strong>
                      {" active tickets"}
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

          {/* Back navigation */}
          <div className={styles.bottomNavigation}>
            <Link
              href="/#events"
              className={styles.backLink}
            >
              ← Browse more events
            </Link>
          </div>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}