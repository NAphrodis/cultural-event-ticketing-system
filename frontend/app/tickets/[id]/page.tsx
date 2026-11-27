"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";

import SiteHeader from "@/components/SiteHeader";
import type { EventSummary } from "@/components/EventCard";

import { getEventImage } from "@/lib/event-images";
import type { TicketRecord } from "@/lib/tickets";

import {
  API_ROUTES,
  ApiError,
  apiGet,
  apiPost,
} from "@/lib/api";

import styles from "./page.module.css";

interface TicketPageData {
  ticket: TicketRecord;
  event: EventSummary | null;
}

type TicketLoadState =
  | {
      ticketId: string;
      status: "loading";
    }
  | {
      ticketId: string;
      status: "success";
      data: TicketPageData;
    }
  | {
      ticketId: string;
      status: "not-found";
    }
  | {
      ticketId: string;
      status: "error";
      message: string;
      requiresLogin: boolean;
    };

/**
 * Retrieves one ticket owned by the authenticated user
 * and attempts to retrieve its associated event.
 */
async function fetchTicketDetails(
  ticketId: string,
  signal?: AbortSignal
): Promise<TicketPageData> {
  const ticket = await apiGet<TicketRecord>(
    API_ROUTES.ticket(ticketId),
    {
      auth: "required",
      signal,
    }
  );

  if (
    !ticket ||
    typeof ticket.id !== "string" ||
    typeof ticket.event_id !== "string" ||
    typeof ticket.buyer_id !== "string" ||
    typeof ticket.code !== "string" ||
    typeof ticket.scanned !== "boolean" ||
    !["ACTIVE", "CANCELLED"].includes(ticket.status) ||
    !(
      ticket.cancelled_at === null ||
      typeof ticket.cancelled_at === "string"
    ) ||
    (ticket.status === "ACTIVE" && ticket.cancelled_at !== null) ||
    (ticket.status === "CANCELLED" && ticket.cancelled_at === null)
  ) {
    throw new Error(
      "The server returned incomplete or inconsistent ticket information."
    );
  }

  let event: EventSummary | null = null;

  try {
    event = await apiGet<EventSummary>(
      API_ROUTES.event(ticket.event_id),
      {
        auth: "none",
        signal,
      }
    );
  } catch {
    // The ticket can still be displayed without event details.
    event = null;
  }

  return {
    ticket,
    event,
  };
}

export default function TicketDetailPage() {
  const params = useParams<{ id: string }>();
  const ticketId = params.id;

  const [loadState, setLoadState] = useState<TicketLoadState>({
    ticketId,
    status: "loading",
  });

  const currentLoadState: TicketLoadState =
    loadState.ticketId === ticketId
      ? loadState
      : { ticketId, status: "loading" };

  const isLoading = currentLoadState.status === "loading";

  const ticketData =
    currentLoadState.status === "success"
      ? currentLoadState.data
      : null;

  const errorMessage =
    currentLoadState.status === "error"
      ? currentLoadState.message
      : null;

  const requiresLogin =
    currentLoadState.status === "error" &&
    currentLoadState.requiresLogin;

  const isNotFound = currentLoadState.status === "not-found";

  const [cancellationRequiresLogin, setCancellationRequiresLogin] =
    useState(false);

  const [isCancelling, setIsCancelling] = useState(false);

  const [cancellationError, setCancellationError] = useState<
    string | null
  >(null);

  const [cancellationSuccess, setCancellationSuccess] = useState<
    string | null
  >(null);

  /**
   * Loads ticket details whenever the ticket ID changes.
   */
  useEffect(() => {
    const controller = new AbortController();

    void fetchTicketDetails(ticketId, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) {
          return;
        }

        setLoadState({
          ticketId,
          status: "success",
          data: result,
        });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }

        if (
          error instanceof ApiError &&
          error.status === 404
        ) {
          setLoadState({
            ticketId,
            status: "not-found",
          });
          return;
        }

        setLoadState({
          ticketId,
          status: "error",
          message:
            error instanceof Error
              ? error.message
              : "Unable to retrieve ticket information.",
          requiresLogin:
            error instanceof ApiError && error.status === 401,
        });
      });

    return () => {
      controller.abort();
    };
  }, [ticketId]);

  /**
   * Allows the user to retry a failed request.
   */
  const handleRetry = async () => {
    setLoadState({
      ticketId,
      status: "loading",
    });

    try {
      const result = await fetchTicketDetails(ticketId);

      setLoadState({
        ticketId,
        status: "success",
        data: result,
      });
    } catch (error: unknown) {
      if (
        error instanceof ApiError &&
        error.status === 404
      ) {
        setLoadState({
          ticketId,
          status: "not-found",
        });
      } else {
        setLoadState({
          ticketId,
          status: "error",
          message:
            error instanceof Error
              ? error.message
              : "Unable to retrieve ticket information.",
          requiresLogin:
            error instanceof ApiError && error.status === 401,
        });
      }
    }
  };

  /**
   * Cancels the ticket through the Django API.
   * The backend remains authoritative for all cancellation rules.
   */
  const handleCancelTicket = async () => {
    if (!ticketData) {
      return;
    }

    const currentTicket = ticketData.ticket;

    if (
      currentTicket.status !== "ACTIVE" ||
      currentTicket.scanned ||
      isCancelling
    ) {
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to cancel this ticket? This action cannot be undone. No refund will be issued."
    );

    if (!confirmed) {
      return;
    }

    setIsCancelling(true);
    setCancellationError(null);
    setCancellationSuccess(null);
    setCancellationRequiresLogin(false);

    try {
      const updatedTicket = await apiPost<TicketRecord>(
        API_ROUTES.cancelTicket(currentTicket.id),
        {},
        { auth: "required" }
      );

      /**
       * Validate the complete response before updating the UI.
       * Do not trust a partial or mismatched ticket response.
       */
      if (
        !updatedTicket ||
        updatedTicket.id !== currentTicket.id ||
        updatedTicket.event_id !== currentTicket.event_id ||
        updatedTicket.buyer_id !== currentTicket.buyer_id ||
        updatedTicket.code !== currentTicket.code ||
        updatedTicket.scanned !== false ||
        updatedTicket.status !== "CANCELLED" ||
        typeof updatedTicket.cancelled_at !== "string" ||
        Number.isNaN(Date.parse(updatedTicket.cancelled_at))
      ) {
        throw new Error(
          "The server did not return a valid cancelled ticket."
        );
      }

      setLoadState((previous) => {
        if (
          previous.ticketId !== ticketId ||
          previous.status !== "success" ||
          previous.data.ticket.id !== currentTicket.id
        ) {
          return previous;
        }

        return {
          ...previous,
          data: {
            ...previous.data,
            ticket: updatedTicket,
          },
        };
      });

      setCancellationSuccess(
        "Your ticket has been cancelled successfully."
      );
    } catch (error: unknown) {
      if (
        error instanceof ApiError &&
        error.status === 401
      ) {
        setCancellationRequiresLogin(true);
      }

      setCancellationError(
        error instanceof Error
          ? error.message
          : "Unable to cancel this ticket."
      );
    } finally {
      setIsCancelling(false);
    }
  };

  const ticket = ticketData?.ticket ?? null;
  const event = ticketData?.event ?? null;

  const eventImage = ticket
    ? getEventImage(ticket.event_id)
    : null;

  const isCancelled = ticket?.status === "CANCELLED";
  const isScanned = ticket?.scanned === true;

  const canCancel =
    ticket?.status === "ACTIVE" &&
    !ticket.scanned;

  const ticketStatusLabel = isCancelled
    ? "Cancelled"
    : isScanned
      ? "Already used"
      : "Valid";

  return (
    <>
      <div className={styles.siteHeader}>
        <SiteHeader />
      </div>

      <main className={styles.page}>
        <div className={styles.container}>
          {/* Navigation */}
          <div className={styles.navigation}>
            <Link
              href="/tickets"
              className={styles.backLink}
            >
              <span aria-hidden="true">←</span>
              Back to My Tickets
            </Link>
          </div>

          {/* Loading */}
          {isLoading && (
            <div
              className={styles.loadingPanel}
              aria-busy="true"
              aria-label="Loading ticket"
            >
              <div className={styles.loadingImage} />
              <div className={styles.loadingLine} />
              <div className={styles.loadingLineShort} />
              <div className={styles.loadingQR} />
            </div>
          )}

          {/* Not found */}
          {!isLoading && isNotFound && (
            <div className={styles.statusPanel} role="status">
              <span className={styles.statusIcon}>404</span>

              <h1>Ticket not found</h1>

              <p>
                This ticket does not exist or is not available
                to your account.
              </p>

              <Link
                href="/tickets"
                className={styles.primaryButton}
              >
                Return to My Tickets
              </Link>
            </div>
          )}

          {/* Error */}
          {!isLoading &&
            errorMessage &&
            !isNotFound && (
              <div className={styles.statusPanel} role="alert">
                <h1>Unable to load ticket</h1>

                <p>{errorMessage}</p>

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

          {/* Successful ticket response */}
          {!isLoading &&
            !errorMessage &&
            !isNotFound &&
            ticket && (
              <article className={styles.ticketPage}>
                {/* Event image */}
                <div className={styles.eventImage}>
                  <Image
                    src={
                      eventImage?.src ??
                      "/images/event-placeholder.jpg"
                    }
                    alt={eventImage?.alt ?? "Cultural event"}
                    fill
                    priority
                    sizes="(max-width: 768px) 100vw, 1000px"
                    className={styles.eventImageMedia}
                  />

                  <span className={styles.imageBadge}>
                    Cultural event ticket
                  </span>
                </div>

                {/* Ticket heading */}
                <div className={styles.ticketHeading}>
                  <div>
                    <p className={styles.eyebrow}>
                      Your event ticket
                    </p>

                    <h1 className={styles.eventTitle}>
                      {event?.title ?? "Cultural event"}
                    </h1>
                  </div>

                  <span
                    className={
                      isCancelled
                        ? styles.cancelledBadge
                        : isScanned
                          ? styles.usedBadge
                          : styles.validBadge
                    }
                  >
                    {ticketStatusLabel}
                  </span>
                </div>

                <p className={styles.description}>
                  {isCancelled
                    ? "This ticket has been cancelled and can no longer be used for event entry."
                    : isScanned
                      ? "This ticket has already been used at the event entrance."
                      : "Present this QR code at the event entrance for ticket verification."}
                </p>

                {/* Ticket and QR information */}
                <div className={styles.ticketGrid}>
                  {/* Ticket details */}
                  <section className={styles.ticketInformation}>
                    <h2>Ticket information</h2>

                    <div className={styles.detailRow}>
                      <span>Ticket code</span>

                      <strong className={styles.codeValue}>
                        {ticket.code}
                      </strong>
                    </div>

                    <div className={styles.detailRow}>
                      <span>Ticket ID</span>

                      <strong>{ticket.id}</strong>
                    </div>

                    <div className={styles.detailRow}>
                      <span>Event</span>

                      <strong>
                        {event?.title ?? "Cultural event"}
                      </strong>
                    </div>

                    <div className={styles.detailRow}>
                      <span>Ticket status</span>

                      <strong>
                        {isCancelled
                          ? "Cancelled"
                          : isScanned
                            ? "Already scanned"
                            : "Not scanned"}
                      </strong>
                    </div>

                    {isCancelled && ticket.cancelled_at && (
                      <div className={styles.detailRow}>
                        <span>Cancelled on</span>

                        <strong>
                          {new Date(
                            ticket.cancelled_at
                          ).toLocaleString()}
                        </strong>
                      </div>
                    )}

                    <div className={styles.ticketNotice}>
                      <strong>
                        Important information
                      </strong>

                      <p>
                        {isCancelled
                          ? "This ticket is no longer valid for entry. It cannot be reactivated or used again."
                          : isScanned
                            ? "This ticket has already been used. Each ticket can only be scanned once."
                            : "Each ticket can only be used once. Do not share your ticket code or QR code with other people."}
                      </p>
                    </div>
                  </section>

                  {/* QR Code */}
                  <section className={styles.qrPanel}>
                    <h2>Your QR Code</h2>

                    <p className={styles.qrDescription}>
                      {isCancelled
                        ? "This QR code is retained for your ticket record only."
                        : isScanned
                          ? "This QR code has already been used."
                          : "Scan this code at the event entrance."}
                    </p>

                    <div className={styles.qrFrame}>
                      <QRCodeSVG
                        value={ticket.code}
                        size={220}
                        level="H"
                        title={`QR code for ticket ${ticket.code}`}
                        bgColor="#ffffff"
                        fgColor="#173d32"
                      />
                    </div>

                    <p className={styles.qrCodeText}>
                      {ticket.code}
                    </p>

                    <span className={styles.qrInstruction}>
                      {isCancelled
                        ? "Cancelled ticket — not valid for entry."
                        : isScanned
                          ? "This ticket has already been used."
                          : "Keep this code available when arriving at the event."}
                    </span>
                  </section>
                </div>

                {/* Cancellation feedback */}
                {cancellationSuccess && (
                  <div
                    role="status"
                    className={styles.ticketNotice}
                  >
                    <strong>Cancellation confirmed</strong>
                    <p>{cancellationSuccess}</p>
                  </div>
                )}

                {cancellationError && (
                  <div
                    role="alert"
                    className={styles.ticketNotice}
                  >
                    <strong>Cancellation unsuccessful</strong>
                    <p>{cancellationError}</p>

                    {cancellationRequiresLogin && (
                      <p>
                        <Link href="/login">
                          Log in again
                        </Link>
                      </p>
                    )}
                  </div>
                )}

                {/* Ticket actions */}
                <div className={styles.actions}>
                  {canCancel && (
                    <button
                      type="button"
                      className={styles.cancelButton}
                      onClick={handleCancelTicket}
                      disabled={isCancelling}
                    >
                      {isCancelling
                        ? "Cancelling..."
                        : "Cancel ticket"}
                    </button>
                  )}

                  {!isCancelled && (
                    <button
                      type="button"
                      className={styles.printButton}
                      onClick={() => window.print()}
                    >
                      <span aria-hidden="true">▣</span>
                      Print ticket
                    </button>
                  )}

                  <Link
                    href="/tickets"
                    className={styles.secondaryButton}
                  >
                    My Tickets
                  </Link>
                </div>
              </article>
            )}

          {/* Footer */}
          <footer className={styles.footer}>
            <p>Cultural Events Ticketing System</p>

            <p>
              Discover events. Celebrate culture.
              Connect with communities.
            </p>
          </footer>
        </div>
      </main>
    </>
  );
}