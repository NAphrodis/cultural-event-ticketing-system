
"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";

import styles from "./page.module.css";

import type { EventSummary } from "@/components/EventCard";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

import { getEventImage } from "@/lib/event-images";

import {
  API_ROUTES,
  ApiError,
  apiGet,
  apiPost,
} from "@/lib/api";

/**
 * Ticket response returned by Django.
 */
interface TicketRecord {
  id: string;
  event_id: string;
  buyer_id: string;
  code: string;
  scanned: boolean;
}

/**
 * Retrieves one event from Django.
 */
async function fetchEvent(
  eventId: string,
  signal?: AbortSignal
): Promise<EventSummary> {
  const result = await apiGet<EventSummary>(
    API_ROUTES.event(eventId),
    {
      auth: "none",
      signal,
    }
  );

  if (
    !result ||
    typeof result !== "object" ||
    typeof result.id !== "string" ||
    typeof result.title !== "string"
  ) {
    throw new Error(
      "The server returned invalid event information."
    );
  }

  return result;
}

/**
 * Formats ticket prices in Rwandan Francs.
 */
function formatPrice(price: string | number): string {
  const amount = Number(price);

  if (!Number.isFinite(amount)) {
    return "Price unavailable";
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

/**
 * Formats event date and time using Rwanda's timezone.
 */
function formatEventDateTime(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Date and time unavailable";
  }

  return new Intl.DateTimeFormat("en-RW", {
    timeZone: "Africa/Kigali",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

/**
 * Loading placeholder.
 */
function DetailSkeleton() {
  return (
    <div
      className={styles.skeleton}
      aria-busy="true"
      aria-label="Loading event details"
    >
      <div className={styles.skeletonLabel} />
      <div className={styles.skeletonTitle} />
      <div className={styles.skeletonText} />

      <div className={styles.skeletonCards}>
        <div className={styles.skeletonCard} />
        <div className={styles.skeletonCard} />
      </div>
    </div>
  );
}

export default function EventDetailPage() {
  const params = useParams<{ id: string }>();
  const eventId = params.id;

  const [event, setEvent] = useState<EventSummary | null>(null);

  const [isLoading, setIsLoading] = useState(true);

  const [currentTime, setCurrentTime] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCurrentTime(Date.now());
    }, 30_000);

    return () => {
      window.clearInterval(timer);
    };
  }, []);

  const [errorMessage, setErrorMessage] = useState<string | null>(
    null
  );

  const [isNotFound, setIsNotFound] = useState(false);

  // Ticket purchase state
  const [isPurchasing, setIsPurchasing] = useState(false);

  const [purchaseError, setPurchaseError] = useState<string | null>(
    null
  );

  const [requiresLogin, setRequiresLogin] = useState(false);

  const [purchasedTicket, setPurchasedTicket] =
    useState<TicketRecord | null>(null);

  /**
   * Gets the image associated with the selected event.
   */
  const eventImage = event
    ? {
        src: event.image_url || getEventImage(event.id).src,
        alt: event.image_url
          ? `${event.title} event image`
          : getEventImage(event.id).alt,
      }
    : null;

  const eventEndTimestamp = event
    ? Date.parse(event.end_datetime)
    : NaN;

  const eventHasEnded =
    Number.isFinite(eventEndTimestamp) &&
    currentTime >= eventEndTimestamp;

  /**
   * Loads the selected event when the route ID changes.
   */
  useEffect(() => {
    const controller = new AbortController();

    void fetchEvent(eventId, controller.signal)
      .then((loadedEvent) => {
        if (controller.signal.aborted) {
          return;
        }

        setEvent(loadedEvent);
        setErrorMessage(null);
        setIsNotFound(false);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }

        setEvent(null);

        if (
          error instanceof ApiError &&
          error.status === 404
        ) {
          setIsNotFound(true);
          return;
        }

        setErrorMessage(
          error instanceof Error
            ? error.message
            : "An unexpected error occurred while loading this event."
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
  }, [eventId]);

  /**
   * Retries loading the event.
   */
  const handleRetry = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    setIsNotFound(false);

    try {
      const loadedEvent = await fetchEvent(eventId);

      setEvent(loadedEvent);
    } catch (error: unknown) {
      setEvent(null);

      if (
        error instanceof ApiError &&
        error.status === 404
      ) {
        setIsNotFound(true);
      } else {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Unable to retrieve event information."
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Purchases one ticket for the selected event.
   *
   * The client sends only event_id.
   * Django obtains buyer_id from the verified access token.
   */
  const handlePurchase = async () => {
    if (!event || isPurchasing || eventHasEnded) {
      return;
    }

    setIsPurchasing(true);
    setPurchaseError(null);
    setRequiresLogin(false);
    setPurchasedTicket(null);

    try {
      const ticket = await apiPost<TicketRecord>(
        API_ROUTES.tickets,
        {
          event_id: event.id,
        },
        {
          auth: "required",
        }
      );

      // Validate the essential fields returned by Django.
      if (
        !ticket ||
        typeof ticket.id !== "string" ||
        typeof ticket.code !== "string" ||
        typeof ticket.event_id !== "string"
      ) {
        throw new Error(
          "The server returned incomplete ticket information."
        );
      }

      setPurchasedTicket(ticket);
    } catch (error: unknown) {
      if (error instanceof ApiError) {
        if (error.code === "EVENT_ALREADY_ENDED") {
          setPurchaseError(
            "This event has ended. Ticket purchases are no longer available."
          );
        } else if (
          error.status === 401 ||
          error.code === "AUTH_REQUIRED"
        ) {
          setRequiresLogin(true);

          setPurchaseError(
            "You must log in before purchasing a ticket."
          );
        } else if (error.status === 403) {
          setPurchaseError(
            "Only attendee accounts can purchase tickets. Organiser accounts cannot perform this action."
          );
        } else {
          // Preserve the actual error returned by Django.
          setPurchaseError(error.message);
        }
      } else {
        setPurchaseError(
          error instanceof Error
            ? error.message
            : "An unexpected error occurred while purchasing the ticket."
        );
      }
    } finally {
      setIsPurchasing(false);
    }
  };

  return (
    <>
      {/* Shared navigation and authentication header */}
      <SiteHeader />

      <main className={styles.page}>
        <div className={styles.container}>

          {/* Back navigation */}
          <div className={styles.header}>
            <Link
              href="/#events"
              className={styles.backLink}
            >
              <span aria-hidden="true">←</span>
              Back to events
            </Link>
          </div>

          {/* Main event content */}
          <section
            className={styles.content}
            aria-labelledby="event-title"
          >

            {/* Loading state */}
            {isLoading && <DetailSkeleton />}

            {/* Not found state */}
            {!isLoading && isNotFound && (
              <div className={styles.statusPanel} role="status">
                <span className={styles.statusIcon}>404</span>

                <h1 className={styles.statusTitle}>
                  Event not found
                </h1>

                <p className={styles.statusDescription}>
                  The event you are looking for does not exist
                  or is no longer available.
                </p>

                <Link
                  href="/#events"
                  className={styles.primaryButton}
                >
                  Browse events
                </Link>
              </div>
            )}

            {/* General error state */}
            {!isLoading && errorMessage && (
              <div className={styles.statusPanel} role="alert">
                <h1 className={styles.statusTitle}>
                  Unable to load event
                </h1>

                <p className={styles.errorMessage}>
                  {errorMessage}
                </p>

                <p className={styles.statusDescription}>
                  Check your connection and ensure the Django
                  backend is running.
                </p>

                <button
                  type="button"
                  className={styles.primaryButton}
                  onClick={handleRetry}
                >
                  Try again
                </button>
              </div>
            )}

            {/* Successful event response */}
            {!isLoading &&
              !errorMessage &&
              !isNotFound &&
              event &&
              eventImage && (
                <article className={styles.eventDetail}>

                  {/* Event image */}
                  <div className={styles.eventImage}>
                    <Image
                      src={eventImage.src}
                      alt={eventImage.alt}
                      fill
                      priority
                      sizes="(max-width: 768px) 100vw, 1100px"
                      className={styles.eventImageMedia}
                    />

                    <span className={styles.imageBadge}>
                      Cultural experience
                    </span>
                  </div>

                  {/* Event heading */}
                  <div className={styles.eventHeading}>
                    <span className={styles.category}>
                      Cultural event
                    </span>

                    <p className={styles.eventReference}>
                      Event details
                    </p>
                  </div>

                  {/* Event title */}
                  <h1
                    id="event-title"
                    className={styles.eventTitle}
                  >
                    {event.title}
                  </h1>

                  <p className={styles.eventDescription}>
                    Explore this cultural event and review its
                    ticket information before proceeding.
                  </p>

                  {/* Event information */}
                  <div className={styles.informationGrid}>

                    <section className={styles.informationCard}>
                      <span className={styles.cardLabel}>
                        Total event capacity
                      </span>

                      <strong className={styles.cardValue}>
                        {event.capacity.toLocaleString("en-RW")}
                      </strong>

                      <span className={styles.cardDescription}>
                        Maximum number of tickets
                      </span>
                    </section>

                    <section className={styles.informationCard}>
                      <span className={styles.cardLabel}>
                        Ticket price
                      </span>

                      <strong className={styles.priceValue}>
                        {formatPrice(event.price)}
                      </strong>

                      <span className={styles.cardDescription}>
                        Price per ticket
                      </span>
                    </section>

                    <section className={styles.informationCard}>
                      <span className={styles.cardLabel}>
                        Event starts
                      </span>

                      <strong className={styles.cardValue}>
                        {formatEventDateTime(event.start_datetime)}
                      </strong>

                      <span className={styles.cardDescription}>
                        Rwanda local time (Africa/Kigali)
                      </span>
                    </section>

                    <section className={styles.informationCard}>
                      <span className={styles.cardLabel}>
                        Event ends
                      </span>

                      <strong className={styles.cardValue}>
                        {formatEventDateTime(event.end_datetime)}
                      </strong>

                      <span className={styles.cardDescription}>
                        Rwanda local time (Africa/Kigali)
                      </span>
                    </section>

                  </div>

                  {/* Purchase information */}
                  <div className={styles.notice}>
                    <strong>Before purchasing</strong>

                    <p>
                      Review the event information and ticket price.
                      Your ticket will be generated after a
                      successful purchase.
                    </p>
                  </div>

                  {/* Ticket purchase section */}
                  <section
                    className={styles.purchasePanel}
                    aria-labelledby="purchase-heading"
                  >
                    <div className={styles.purchaseIntro}>
                      <h2 id="purchase-heading">
                        Ready to attend?
                      </h2>

                      <p>
                        Purchase your ticket to secure your place
                        at this cultural event.
                      </p>
                    </div>

                    {eventHasEnded && (
                      <div className={styles.purchaseError} role="status">
                        <strong>Event ended</strong>
                        <p>
                          This event has ended. Ticket purchases are no longer available.
                        </p>
                      </div>
                    )}

                    <button
                      type="button"
                      className={styles.purchaseButton}
                      onClick={handlePurchase}
                      disabled={isPurchasing || eventHasEnded}
                    >
                      {isPurchasing
                        ? "Purchasing..."
                        : purchasedTicket
                          ? "Buy another ticket"
                          : "Buy Ticket"}
                    </button>

                    {/* Purchase error */}
                    {purchaseError && (
                      <div
                        className={styles.purchaseError}
                        role="alert"
                      >
                        <p>{purchaseError}</p>

                        {requiresLogin && (
                          <Link
                            href="/login"
                            className={styles.loginLink}
                          >
                            Log in to continue
                          </Link>
                        )}
                      </div>
                    )}

                    {/* Purchase success */}
                    {purchasedTicket && (
                      <div
                        className={styles.purchaseSuccess}
                        role="status"
                        aria-live="polite"
                      >
                        <strong>
                          Ticket purchased successfully!
                        </strong>

                        <p>
                          Your ticket has been created. Keep the
                          following ticket code safe.
                        </p>

                        <code className={styles.ticketCode}>
                          {purchasedTicket.code}
                        </code>

                        <p className={styles.ticketNote}>
                          You can purchase another ticket or
                          return to the events list.
                        </p>
                      </div>
                    )}
                  </section>

                  {/* Bottom actions */}
                  <div className={styles.bottomActions}>
                    <Link
                      href="/#events"
                      className={styles.secondaryButton}
                    >
                      Back to events
                    </Link>
                  </div>

                </article>
              )}

          </section>
        </div>
      </main>

      {/* Shared professional footer */}
      <SiteFooter />
    </>
  );
}
