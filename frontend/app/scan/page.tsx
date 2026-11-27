
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

import type { Html5Qrcode as Html5QrcodeInstance } from "html5-qrcode";

import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

import {
  API_ROUTES,
  ApiError,
  apiPost,
} from "@/lib/api";

import {
  getAppRole,
  getCurrentUser,
} from "@/lib/supabase";

import type { TicketRecord } from "@/lib/tickets";

import styles from "./page.module.css";

type AccessState =
  | "checking"
  | "organiser"
  | "unauthenticated"
  | "forbidden";

interface ScanResult {
  type: "success" | "error";
  title: string;
  message: string;
  ticketCode: string;
}

export default function GateScannerPage() {
  const [accessState, setAccessState] =
    useState<AccessState>("checking");

  const [isStartingCamera, setIsStartingCamera] = useState(false);

  const [isCameraActive, setIsCameraActive] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);

  const [cameraName, setCameraName] = useState("");

  const [scannerError, setScannerError] = useState<string | null>(
    null
  );

  const [scanResult, setScanResult] =
    useState<ScanResult | null>(null);

  const scannerRef = useRef<Html5QrcodeInstance | null>(null);

  const scannerStartedRef = useRef(false);

  const processingRef = useRef(false);

  // Prevents multiple camera-start operations.
  const isStartingRef = useRef(false);

  // Tracks whether the component is still mounted.
  const isMountedRef = useRef(false);

  // Records a stop request made while the camera is starting.
  const stopRequestedRef = useRef(false);

  // Prevents duplicate cleanup operations.
  const stopPromiseRef = useRef<Promise<void> | null>(null);

  /**
   * Checks the signed-in user's application role.
   *
   * This frontend check improves the user experience.
   * Django remains responsible for enforcing organiser permissions.
   */
  useEffect(() => {
    isMountedRef.current = true;
    stopRequestedRef.current = false;

    let isActive = true;

    void getCurrentUser()
      .then((user) => {
        if (!isActive || !isMountedRef.current) {
          return;
        }

        if (!user) {
          setAccessState("unauthenticated");
          return;
        }

        setAccessState(
          getAppRole(user) === "organiser"
            ? "organiser"
            : "forbidden"
        );
      })
      .catch(() => {
        if (isActive && isMountedRef.current) {
          setAccessState("unauthenticated");
        }
      });

    return () => {
      isActive = false;
      isMountedRef.current = false;
      stopRequestedRef.current = true;

      // If startup is still in progress, handleStartScanner()
      // will complete the cleanup after scanner.start() settles.
      void stopScanner();
    };
  }, []);

  /**
   * Stops the camera and releases scanner resources safely.
   *
   * If scanner.start() is still pending, cleanup is deferred
   * until the start operation settles.
   */
  async function stopScanner() {
    stopRequestedRef.current = true;

    // Reuse an existing cleanup operation instead of running
    // stop() and clear() more than once.
    if (stopPromiseRef.current) {
      await stopPromiseRef.current;
      return;
    }

    const cleanupPromise = Promise.resolve().then(async () => {
      const scanner = scannerRef.current;

      if (!scanner) {
        if (isMountedRef.current) {
          setIsCameraActive(false);
          setCameraName("");
        }

        return;
      }

      // Do not clear the scanner while start() is still pending.
      // handleStartScanner() will call this function again
      // after the pending start operation settles.
      if (!scannerStartedRef.current && isStartingRef.current) {
        return;
      }

      if (scannerStartedRef.current) {
        try {
          await scanner.stop();
        } catch {
          // Continue cleanup if the camera has already stopped.
        }

        scannerStartedRef.current = false;
      }

      try {
        scanner.clear();
      } catch {
        // Ignore errors if the scanner has already been cleared.
      }

      if (scannerRef.current === scanner) {
        scannerRef.current = null;
      }

      if (isMountedRef.current) {
        setIsCameraActive(false);
        setCameraName("");
      }
    });

    stopPromiseRef.current = cleanupPromise;

    try {
      await cleanupPromise;
    } finally {
      if (stopPromiseRef.current === cleanupPromise) {
        stopPromiseRef.current = null;
      }
    }
  }

  /**
   * Processes a decoded QR code through Django.
   *
   * The QR code contains only the ticket code.
   * Django performs the authoritative ticket validation.
   */
  async function handleDecodedCode(decodedText: string) {
    if (processingRef.current) {
      return;
    }

    const code = decodedText.trim();

    if (!code) {
      return;
    }

    processingRef.current = true;

    setIsSubmitting(true);
    setScannerError(null);

    // Stop camera immediately to prevent duplicate submissions.
    await stopScanner();

    try {
      const ticket = await apiPost<TicketRecord>(
        API_ROUTES.scanTicket,
        {
          code,
        },
        {
          auth: "required",
        }
      );

      if (
        !ticket ||
        typeof ticket.id !== "string" ||
        typeof ticket.code !== "string" ||
        typeof ticket.scanned !== "boolean"
      ) {
        throw new Error(
          "The server returned incomplete ticket scan information."
        );
      }

      if (!ticket.scanned) {
        throw new Error(
          "The server did not confirm that this ticket was marked as scanned."
        );
      }

      setScanResult({
        type: "success",
        title: "VALID TICKET — ENTRY APPROVED",
        message:
          "Ticket verified successfully. The ticket has been marked as used.",
        ticketCode: ticket.code,
      });
    } catch (error: unknown) {
      let title = "TICKET REJECTED — ENTRY DENIED";
      let message = "Unable to verify this ticket.";

      if (error instanceof ApiError) {
        message = error.message;

        if (error.status === 409) {
          title = "TICKET ALREADY USED";
          message =
            "This ticket has already been used. Entry is not permitted.";
        } else if (error.status === 404) {
          title = "TICKET NOT FOUND";
          message =
            "No matching ticket was found. Entry is not permitted.";
        } else if (error.status === 401) {
          title = "AUTHENTICATION REQUIRED";
          message =
            "Your session is missing or expired. Please log in again.";
        } else if (error.status === 403) {
          title = "ACCESS DENIED";
          message =
            "Your account is not authorised to scan tickets.";
        }
      } else if (error instanceof Error) {
        message = error.message;
      }

      setScanResult({
        type: "error",
        title,
        message,
        ticketCode: code,
      });
    } finally {
      processingRef.current = false;
      setIsSubmitting(false);
    }
  }

  /**
   * Starts the device camera after the organiser's action.
   */
  async function handleStartScanner() {
    if (
      isStartingRef.current ||
      isStartingCamera ||
      isCameraActive ||
      isSubmitting ||
      accessState !== "organiser" ||
      !isMountedRef.current
    ) {
      return;
    }

    isStartingRef.current = true;
    stopRequestedRef.current = false;

    setIsStartingCamera(true);
    setScannerError(null);
    setScanResult(null);

    try {
      // Dynamic import prevents browser-only camera code
      // from being executed during server-side rendering.
      const {
        Html5Qrcode,
        Html5QrcodeSupportedFormats,
      } = await import("html5-qrcode");

      if (
        !isMountedRef.current ||
        stopRequestedRef.current
      ) {
        return;
      }

      const cameras = await Html5Qrcode.getCameras();

      if (
        !isMountedRef.current ||
        stopRequestedRef.current
      ) {
        return;
      }

      if (!cameras || cameras.length === 0) {
        throw new Error(
          "No camera was detected on this device."
        );
      }

      // Prefer the back camera on mobile devices.
      const selectedCamera =
        cameras.find((camera) =>
          /back|rear|environment/i.test(camera.label)
        ) ?? cameras[0];

      const scanner = new Html5Qrcode(
        "ticket-qr-reader",
        {
          formatsToSupport: [
            Html5QrcodeSupportedFormats.QR_CODE,
          ],
          verbose: false,
        }
      );

      scannerRef.current = scanner;

      if (
        !isMountedRef.current ||
        stopRequestedRef.current
      ) {
        await stopScanner();
        return;
      }

      await scanner.start(
        selectedCamera.id,
        {
          fps: 10,
          qrbox: {
            width: 250,
            height: 250,
          },
          aspectRatio: 1,
        },
        (decodedText) => {
          void handleDecodedCode(decodedText);
        },
        () => {
          // Normal frame decoding failures are ignored.
          // The scanner continues searching for a valid QR code.
        }
      );

      scannerStartedRef.current = true;

      // The component may have unmounted or a stop may have
      // been requested while scanner.start() was pending.
      if (
        !isMountedRef.current ||
        stopRequestedRef.current
      ) {
        await stopScanner();
        return;
      }

      setCameraName(
        selectedCamera.label || "Selected camera"
      );

      setIsCameraActive(true);
    } catch (error: unknown) {
      // Allow stopScanner() to clear the scanner if startup failed.
      isStartingRef.current = false;

      await stopScanner();

      if (isMountedRef.current) {
        setScannerError(
          error instanceof Error
            ? error.message
            : "Unable to start the camera. Check camera permissions and try again."
        );
      }
    } finally {
      isStartingRef.current = false;

      if (isMountedRef.current) {
        setIsStartingCamera(false);
      }
    }
  }

  /**
   * Clears the previous result and starts scanning another ticket.
   */
  async function handleScanAnotherTicket() {
    if (
      isSubmitting ||
      isStartingRef.current ||
      !isMountedRef.current
    ) {
      return;
    }

    setScanResult(null);
    setScannerError(null);

    await handleStartScanner();
  }

  return (
    <>
      <SiteHeader />

      <main className={styles.page}>
        <div className={styles.container}>
          {/* Page heading */}
          <header className={styles.pageHeading}>
            <p className={styles.eyebrow}>
              Event management
            </p>

            <h1 className={styles.title}>
              Gate Ticket Scanner
            </h1>

            <p className={styles.description}>
              Scan attendee QR codes and verify tickets
              before allowing entry to cultural events.
            </p>
          </header>

          {/* Checking authentication */}
          {accessState === "checking" && (
            <div className={styles.statusPanel}>
              <p>Checking account permissions...</p>
            </div>
          )}

          {/* Unauthenticated */}
          {accessState === "unauthenticated" && (
            <div className={styles.statusPanel}>
              <span className={styles.statusIcon}>!</span>

              <h2>Login required</h2>

              <p>
                You must log in with an organiser account
                before using the gate scanner.
              </p>

              <Link
                href="/login"
                className={styles.primaryButton}
              >
                Log in
              </Link>
            </div>
          )}

          {/* Wrong role */}
          {accessState === "forbidden" && (
            <div className={styles.statusPanel}>
              <span className={styles.statusIcon}>
                !
              </span>

              <h2>Organiser access required</h2>

              <p>
                Your current account does not have permission
                to scan tickets. Please use an organiser account.
              </p>

              <Link
                href="/"
                className={styles.secondaryButton}
              >
                Return to home
              </Link>
            </div>
          )}

          {/* Organiser scanner */}
          {accessState === "organiser" && (
            <section className={styles.scannerSection}>
              {/* Scanner instructions */}
              <div className={styles.instructionPanel}>
                <div className={styles.instructionIcon}>
                  <span aria-hidden="true">⌗</span>
                </div>

                <div>
                  <h2>Verify attendee tickets</h2>

                  <p>
                    Start the camera and position the ticket QR
                    code inside the scanning area.
                  </p>
                </div>
              </div>

              {/* Camera scanner */}
              <div className={styles.scannerCard}>
                <div className={styles.scannerHeader}>
                  <h2>QR Code Scanner</h2>

                  <span
                    className={
                      isCameraActive
                        ? styles.activeBadge
                        : styles.inactiveBadge
                    }
                  >
                    {isCameraActive
                      ? "Camera active"
                      : "Camera stopped"}
                  </span>
                </div>

                <div className={styles.readerWrapper}>
                  <div
                    id="ticket-qr-reader"
                    className={styles.reader}
                  />
                </div>

                {cameraName && isCameraActive && (
                  <p className={styles.cameraName}>
                    Camera: {cameraName}
                  </p>
                )}

                {/* Scanner controls */}
                <div className={styles.scannerActions}>
                  {!isCameraActive ? (
                    <button
                      type="button"
                      className={styles.startButton}
                      onClick={handleStartScanner}
                      disabled={
                        isStartingCamera ||
                        isCameraActive ||
                        isSubmitting
                      }
                    >
                      {isStartingCamera
                        ? "Starting camera..."
                        : "Start Scanner"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={styles.stopButton}
                      onClick={() => void stopScanner()}
                      disabled={isSubmitting || !isCameraActive}
                    >
                      Stop Scanner
                    </button>
                  )}
                </div>

                <p className={styles.scannerHint}>
                  Camera permission will be requested when
                  you start scanning.
                </p>
              </div>

              {/* Scanner error */}
              {scannerError && (
                <div
                  className={styles.errorPanel}
                  role="alert"
                >
                  <strong>Camera error</strong>
                  <p>{scannerError}</p>
                </div>
              )}

              {/* Verification progress */}
              {isSubmitting && (
                <div
                  className={styles.processingPanel}
                  role="status"
                >
                  <span className={styles.spinner} />
                  <p>Verifying ticket with the server...</p>
                </div>
              )}

              {/* Ticket scan result */}
              {scanResult && (
                <div
                  className={
                    scanResult.type === "success"
                      ? styles.successPanel
                      : styles.rejectedPanel
                  }
                  role="status"
                  aria-live="polite"
                >
                  <div className={styles.resultIcon}>
                    {scanResult.type === "success"
                      ? "✓"
                      : "!"}
                  </div>

                  <h2>{scanResult.title}</h2>

                  <p>{scanResult.message}</p>

                  <div className={styles.resultCode}>
                    <span>Scanned ticket code</span>
                    <strong>{scanResult.ticketCode}</strong>
                  </div>

                  <button
                    type="button"
                    className={
                      scanResult.type === "success"
                        ? styles.startButton
                        : styles.secondaryButton
                    }
                    onClick={() => void handleScanAnotherTicket()}
                  >
                    Scan another ticket
                  </button>
                </div>
              )}

              {/* Security information */}
              <div className={styles.securityNotice}>
                <strong>Ticket security</strong>

                <p>
                  Each ticket can only be accepted once.
                  All ticket verification and scan status
                  updates are handled by the Django server.
                </p>
              </div>
            </section>
          )}
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
