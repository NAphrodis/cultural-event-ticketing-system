
"use client";

import {
  useEffect,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import Link from "next/link";
import Image from "next/image";

import type { EventSummary } from "@/components/EventCard";

import {
  API_ROUTES,
  apiDelete,
  apiGet,
  apiPatch,
  apiPost,
} from "@/lib/api";

import {
  getAppRole,
  getCurrentUser,
} from "@/lib/supabase";

import styles from "./page.module.css";

type AccessState =
  | "checking"
  | "organiser"
  | "unauthenticated"
  | "forbidden";

type PageItem = number | "...";

const EVENTS_PER_PAGE = 5;
const MAX_IMAGE_SIZE = 2 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

function getPageNumbers(
  currentPage: number,
  totalPages: number
): PageItem[] {
  if (totalPages <= 7) {
    return Array.from(
      { length: totalPages },
      (_, index) => index + 1
    );
  }

  if (currentPage <= 4) {
    return [1, 2, 3, 4, 5, "...", totalPages];
  }

  if (currentPage >= totalPages - 3) {
    return [
      1,
      "...",
      totalPages - 4,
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

const KIGALI_OFFSET = "+02:00";

/**
 * Converts a datetime-local value into an ISO datetime
 * with the Rwanda timezone offset.
 */
function toKigaliISOString(value: string): string | null {
  if (!value) {
    return null;
  }

  const isoValue = `${value}:00${KIGALI_OFFSET}`;
  const parsedDate = new Date(isoValue);

  if (Number.isNaN(parsedDate.getTime())) {
    return null;
  }

  return isoValue;
}

/**
 * Converts an API datetime into a datetime-local value
 * displayed using Africa/Kigali wall time.
 */
function toKigaliDateTimeLocal(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Kigali",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const getPart = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${getPart("year")}-${getPart("month")}-${getPart("day")}T${getPart("hour")}:${getPart("minute")}`;
}

export default function OrganiserEventsPage() {
  const [accessState, setAccessState] =
    useState<AccessState>("checking");

  const [events, setEvents] = useState<EventSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Search
  const [searchQuery, setSearchQuery] = useState("");

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);

  // Create event form
  const [title, setTitle] = useState("");
  const [capacity, setCapacity] = useState("100");
  const [price, setPrice] = useState("0");

  const [startDateTime, setStartDateTime] = useState("");
  const [endDateTime, setEndDateTime] = useState("");

  const [selectedImage, setSelectedImage] = useState<File | null>(
    null
  );

  const [imagePreviewUrl, setImagePreviewUrl] = useState<
    string | null
  >(null);

  const [isCreating, setIsCreating] = useState(false);

  // Edit event form
  const [editingEventId, setEditingEventId] =
    useState<string | null>(null);

  const [editTitle, setEditTitle] = useState("");
  const [editCapacity, setEditCapacity] = useState("");
  const [editPrice, setEditPrice] = useState("");

  const [editStartDateTime, setEditStartDateTime] = useState("");
  const [editEndDateTime, setEditEndDateTime] = useState("");

  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Delete and feedback states
  const [deletingEventId, setDeletingEventId] =
    useState<string | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(
    null
  );

  // Filter events based on the search query.
  const filteredEvents = events.filter((event) =>
    event.title
      .toLowerCase()
      .includes(searchQuery.trim().toLowerCase())
  );

  // Pagination calculations use filtered events.
  const totalEvents = filteredEvents.length;

  const totalPages = Math.max(
    1,
    Math.ceil(totalEvents / EVENTS_PER_PAGE)
  );

  // Keep the displayed page within the available page range
  // without updating state inside an effect.
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const startIndex = (safeCurrentPage - 1) * EVENTS_PER_PAGE;

  const endIndex = Math.min(
    startIndex + EVENTS_PER_PAGE,
    totalEvents
  );

  const currentEvents = filteredEvents.slice(
    startIndex,
    endIndex
  );

  const pageNumbers = getPageNumbers(
    safeCurrentPage,
    totalPages
  );

  /**
   * Create and clean up the local image preview.
   * FileReader updates state asynchronously through its load callback.
   */
  useEffect(() => {
    if (!selectedImage) {
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImagePreviewUrl(reader.result);
      }
    };

    reader.onerror = () => {
      setImagePreviewUrl(null);
    };

    reader.readAsDataURL(selectedImage);

    return () => {
      reader.abort();
    };
  }, [selectedImage]);

  /**
   * Check the current user's role.
   * Django remains responsible for enforcing permissions.
   */
  useEffect(() => {
    let active = true;

    void getCurrentUser()
      .then((user) => {
        if (!active) {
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
        if (active) {
          setAccessState("unauthenticated");
        }
      });

    return () => {
      active = false;
    };
  }, []);

  /**
   * Load events after organiser access has been confirmed.
   */
  useEffect(() => {
    if (accessState !== "organiser") {
      return;
    }

    const controller = new AbortController();

    void apiGet<EventSummary[]>(
      API_ROUTES.events,
      {
        auth: "none",
        signal: controller.signal,
      }
    )
      .then((result) => {
        if (controller.signal.aborted) {
          return;
        }

        if (!Array.isArray(result)) {
          throw new Error(
            "The server returned an unexpected events response."
          );
        }

        setEvents(result);
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }

        setLoadError(
          error instanceof Error
            ? error.message
            : "Unable to retrieve events."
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
  }, [accessState]);

  /**
   * Reload events.
   */
  const handleRefresh = async () => {
    setIsLoading(true);
    setLoadError(null);

    try {
      const result = await apiGet<EventSummary[]>(
        API_ROUTES.events,
        { auth: "none" }
      );

      if (!Array.isArray(result)) {
        throw new Error(
          "The server returned an unexpected events response."
        );
      }

      setEvents(result);
    } catch (error: unknown) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Unable to retrieve events."
      );
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Validate and select an event image.
   */
  const handleImageChange = (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    setActionError(null);
    setActionSuccess(null);

    const file = event.target.files?.[0];

    if (!file) {
      setSelectedImage(null);
      setImagePreviewUrl(null);
      return;
    }

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setSelectedImage(null);
      setImagePreviewUrl(null);
      event.target.value = "";

      setActionError(
        "Only JPEG, PNG and WebP images are allowed."
      );

      return;
    }

    if (file.size > MAX_IMAGE_SIZE) {
      setSelectedImage(null);
      setImagePreviewUrl(null);
      event.target.value = "";

      setActionError(
        "Image size must not exceed 2 MB."
      );

      return;
    }

    if (file.size === 0) {
      setSelectedImage(null);
      setImagePreviewUrl(null);
      event.target.value = "";

      setActionError(
        "The selected image is empty. Please choose another image."
      );

      return;
    }

    setImagePreviewUrl(null);
    setSelectedImage(file);
  };

  /**
   * Create an event with its image.
   */
  const handleCreateEvent = async (
    formEvent: FormEvent<HTMLFormElement>
  ) => {
    formEvent.preventDefault();

    setActionError(null);
    setActionSuccess(null);

    const cleanTitle = title.trim();
    const capacityValue = Number(capacity);
    const priceValue = Number(price);

    const startDateTimeValue = toKigaliISOString(startDateTime);
    const endDateTimeValue = toKigaliISOString(endDateTime);

    if (!startDateTimeValue || !endDateTimeValue) {
      setActionError(
        "Please enter valid event start and end dates."
      );
      return;
    }

    if (
      new Date(endDateTimeValue).getTime() <=
      new Date(startDateTimeValue).getTime()
    ) {
      setActionError(
        "Event end date and time must be later than the start date and time."
      );
      return;
    }

    if (!cleanTitle) {
      setActionError("Please enter an event title.");
      return;
    }

    if (
      !Number.isInteger(capacityValue) ||
      capacityValue < 1
    ) {
      setActionError(
        "Event capacity must be a whole number greater than zero."
      );
      return;
    }

    if (!Number.isFinite(priceValue) || priceValue < 0) {
      setActionError(
        "Ticket price must be a valid non-negative amount."
      );
      return;
    }

    if (!selectedImage) {
      setActionError(
        "Please select an event image before creating the event."
      );
      return;
    }

    if (!ALLOWED_IMAGE_TYPES.includes(selectedImage.type)) {
      setActionError(
        "Only JPEG, PNG and WebP images are allowed."
      );
      return;
    }

    if (selectedImage.size > MAX_IMAGE_SIZE) {
      setActionError(
        "Image size must not exceed 2 MB."
      );
      return;
    }

    setIsCreating(true);

    try {
      const formData = new FormData();

      formData.append("title", cleanTitle);
      formData.append("capacity", String(capacityValue));
      formData.append("price", priceValue.toFixed(2));
      formData.append("image", selectedImage);
      formData.append("start_datetime", startDateTimeValue);
      formData.append("end_datetime", endDateTimeValue);

      const createdEvent = await apiPost<EventSummary>(
        API_ROUTES.events,
        formData,
        { auth: "required" }
      );

      if (
        !createdEvent ||
        typeof createdEvent.id !== "string" ||
        typeof createdEvent.title !== "string"
      ) {
        throw new Error(
          "The server returned incomplete event information."
        );
      }

      setEvents((current) => [createdEvent, ...current]);

      setCurrentPage(1);

      setTitle("");
      setCapacity("100");
      setPrice("0");
      setSelectedImage(null);
      setImagePreviewUrl(null);
      setStartDateTime("");
      setEndDateTime("");

      setActionSuccess("Event created successfully.");
    } catch (error: unknown) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Unable to create this event."
      );
    } finally {
      setIsCreating(false);
    }
  };

  /**
   * Begin editing an event.
   */
  const handleStartEdit = (event: EventSummary) => {
    setEditingEventId(event.id);
    setEditTitle(event.title);
    setEditCapacity(String(event.capacity));
    setEditPrice(String(event.price));

    setEditStartDateTime(
      toKigaliDateTimeLocal(event.start_datetime)
    );

    setEditEndDateTime(
      toKigaliDateTimeLocal(event.end_datetime)
    );

    setActionError(null);
    setActionSuccess(null);
  };

  /**
   * Save event title, capacity, price and date/time.
   */
  const handleSaveEdit = async (
    formEvent: FormEvent<HTMLFormElement>
  ) => {
    formEvent.preventDefault();

    if (!editingEventId) {
      return;
    }

    const cleanTitle = editTitle.trim();
    const capacityValue = Number(editCapacity);
    const priceValue = Number(editPrice);

    const startDateTimeValue = toKigaliISOString(editStartDateTime);
    const endDateTimeValue = toKigaliISOString(editEndDateTime);

    if (!startDateTimeValue || !endDateTimeValue) {
      setActionError(
        "Please enter valid event start and end dates."
      );
      return;
    }

    if (
      new Date(endDateTimeValue).getTime() <=
      new Date(startDateTimeValue).getTime()
    ) {
      setActionError(
        "Event end date and time must be later than the start date and time."
      );
      return;
    }

    if (!cleanTitle) {
      setActionError("Event title cannot be empty.");
      return;
    }

    if (
      !Number.isInteger(capacityValue) ||
      capacityValue < 1
    ) {
      setActionError(
        "Event capacity must be a whole number greater than zero."
      );
      return;
    }

    if (!Number.isFinite(priceValue) || priceValue < 0) {
      setActionError(
        "Ticket price must be a valid non-negative amount."
      );
      return;
    }

    setIsSavingEdit(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      const updatedEvent = await apiPatch<EventSummary>(
        API_ROUTES.event(editingEventId),
        {
          title: cleanTitle,
          capacity: capacityValue,
          price: priceValue,
          start_datetime: startDateTimeValue,
          end_datetime: endDateTimeValue,
        },
        { auth: "required" }
      );

      setEvents((current) =>
        current.map((event) =>
          event.id === updatedEvent.id
            ? updatedEvent
            : event
        )
      );

      setEditingEventId(null);
      setActionSuccess("Event updated successfully.");
    } catch (error: unknown) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Unable to update this event."
      );
    } finally {
      setIsSavingEdit(false);
    }
  };

  /**
   * Delete an event.
   */
  const handleDeleteEvent = async (event: EventSummary) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${event.title}"?`
    );

    if (!confirmed) {
      return;
    }

    setDeletingEventId(event.id);
    setActionError(null);
    setActionSuccess(null);

    try {
      await apiDelete<void>(
        API_ROUTES.event(event.id),
        { auth: "required" }
      );

      setEvents((current) =>
        current.filter((item) => item.id !== event.id)
      );

      if (editingEventId === event.id) {
        setEditingEventId(null);
      }

      setActionSuccess("Event deleted successfully.");
    } catch (error: unknown) {
      setActionError(
        error instanceof Error
          ? error.message
          : "Unable to delete this event."
      );
    } finally {
      setDeletingEventId(null);
    }
  };

  return (
    <main className={styles.page}>
      <div className={styles.container}>

        {/* Page heading */}
        <header className={styles.pageHeading}>
          <p className={styles.eyebrow}>
            Event administration
          </p>

          <h1 className={styles.title}>
            Manage Events
          </h1>

          <p className={styles.description}>
            Create, update and manage cultural events
            available on the ticketing platform.
          </p>
        </header>

        {/* Role checking */}
        {accessState === "checking" && (
          <div className={styles.statusPanel}>
            Checking organiser permissions...
          </div>
        )}

        {/* Login required */}
        {accessState === "unauthenticated" && (
          <div className={styles.statusPanel}>
            <h2>Login required</h2>

            <p>
              Please log in using an organiser account
              to manage events.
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
            <h2>Organiser access required</h2>

            <p>
              Your account is not authorised to manage events.
              Please use an organiser account.
            </p>

            <Link
              href="/"
              className={styles.secondaryButton}
            >
              Return to home
            </Link>
          </div>
        )}

        {/* Organiser content */}
        {accessState === "organiser" && (
          <>

            {/* Create event form */}
            <section
              className={styles.formPanel}
              aria-labelledby="create-event-heading"
            >
              <div className={styles.panelHeading}>
                <div>
                  <p className={styles.panelEyebrow}>
                    New event
                  </p>

                  <h2 id="create-event-heading">
                    Create a cultural event
                  </h2>
                </div>

                <span className={styles.panelIcon}>
                  +
                </span>
              </div>

              <form
                className={styles.createForm}
                onSubmit={handleCreateEvent}
              >
                <div className={styles.field}>
                  <label htmlFor="event-title">
                    Event title
                  </label>

                  <input
                    id="event-title"
                    name="title"
                    type="text"
                    value={title}
                    onChange={(event) =>
                      setTitle(event.target.value)
                    }
                    placeholder="Enter event title"
                    maxLength={255}
                    required
                  />
                </div>

                <div className={styles.formGrid}>
                  <div className={styles.field}>
                    <label htmlFor="event-capacity">
                      Capacity
                    </label>

                    <input
                      id="event-capacity"
                      name="capacity"
                      type="number"
                      min="1"
                      step="1"
                      value={capacity}
                      onChange={(event) =>
                        setCapacity(event.target.value)
                      }
                      required
                    />

                    <small>
                      Maximum number of tickets
                    </small>
                  </div>

                  <div className={styles.field}>
                    <label htmlFor="event-price">
                      Ticket price (RWF)
                    </label>

                    <input
                      id="event-price"
                      name="price"
                      type="number"
                      min="0"
                      step="0.01"
                      value={price}
                      onChange={(event) =>
                        setPrice(event.target.value)
                      }
                      required
                    />

                    <small>
                      Enter 0 for a free event
                    </small>
                  </div>
                </div>

                <div className={styles.formGrid}>
                  <div className={styles.field}>
                    <label htmlFor="event-start">
                      Event start date and time
                    </label>

                    <input
                      id="event-start"
                      name="start_datetime"
                      type="datetime-local"
                      value={startDateTime}
                      onChange={(event) =>
                        setStartDateTime(event.target.value)
                      }
                      required
                      disabled={isCreating}
                    />

                    <small>
                      Time zone: Africa/Kigali (UTC+02:00)
                    </small>
                  </div>

                  <div className={styles.field}>
                    <label htmlFor="event-end">
                      Event end date and time
                    </label>

                    <input
                      id="event-end"
                      name="end_datetime"
                      type="datetime-local"
                      value={endDateTime}
                      onChange={(event) =>
                        setEndDateTime(event.target.value)
                      }
                      required
                      disabled={isCreating}
                    />

                    <small>
                      Must be later than the start date and time.
                    </small>
                  </div>
                </div>

                {/* Event image upload */}
                <div className={styles.field}>
                  <label htmlFor="event-image">
                    Event image
                  </label>

                  <input
                    id="event-image"
                    name="image"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleImageChange}
                    disabled={isCreating}
                    required
                  />

                  <small>
                    Choose a JPEG, PNG or WebP image.
                    Maximum file size: 2 MB.
                  </small>
                </div>

                {/* Image preview */}
                {imagePreviewUrl && (
                  <div>
                    <p>
                      <strong>Image preview</strong>
                    </p>

                    <Image
                      src={imagePreviewUrl}
                      alt="Selected event image preview"
                      width={480}
                      height={270}
                      unoptimized
                      style={{
                        width: "100%",
                        maxWidth: "480px",
                        height: "auto",
                        aspectRatio: "16 / 9",
                        objectFit: "cover",
                        borderRadius: "12px",
                      }}
                    />

                    <p>
                      <small>
                        {selectedImage?.name} (
                        {(
                          (selectedImage?.size ?? 0) /
                          (1024 * 1024)
                        ).toFixed(2)}{" "}
                        MB)
                      </small>
                    </p>

                    <button
                      type="button"
                      className={styles.cancelButton}
                      onClick={() => {
                        setSelectedImage(null);
                        setImagePreviewUrl(null);

                        const input = document.getElementById(
                          "event-image"
                        ) as HTMLInputElement | null;

                        if (input) {
                          input.value = "";
                        }
                      }}
                      disabled={isCreating}
                    >
                      Remove image
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  className={styles.primaryButton}
                  disabled={isCreating}
                >
                  {isCreating
                    ? "Creating event..."
                    : "Create event"}
                </button>
              </form>
            </section>

            {/* Feedback */}
            {actionError && (
              <div
                className={styles.errorMessage}
                role="alert"
              >
                {actionError}
              </div>
            )}

            {actionSuccess && (
              <div
                className={styles.successMessage}
                role="status"
              >
                {actionSuccess}
              </div>
            )}

            {/* Event list heading */}
            <section
              className={styles.eventsSection}
              aria-labelledby="events-heading"
            >
              <div className={styles.sectionHeading}>
                <div>
                  <p className={styles.panelEyebrow}>
                    Platform events
                  </p>

                  <h2 id="events-heading">
                    All cultural events
                  </h2>
                </div>

                <button
                  type="button"
                  className={styles.refreshButton}
                  onClick={handleRefresh}
                  disabled={isLoading}
                >
                  {isLoading ? "Loading..." : "Refresh"}
                </button>
              </div>

              {/* Event search */}
              {!isLoading && !loadError && events.length > 0 && (
                <div className={styles.field}>
                  <label htmlFor="event-search">
                    Search events
                  </label>

                  <input
                    id="event-search"
                    type="search"
                    value={searchQuery}
                    onChange={(event) => {
                      setSearchQuery(event.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Search by event title..."
                    aria-label="Search events by title"
                  />
                </div>
              )}

              {/* Loading */}
              {isLoading && (
                <div className={styles.statusPanel}>
                  Loading events...
                </div>
              )}

              {/* Loading error */}
              {!isLoading && loadError && (
                <div
                  className={styles.statusPanel}
                  role="alert"
                >
                  <p>{loadError}</p>

                  <button
                    type="button"
                    className={styles.primaryButton}
                    onClick={handleRefresh}
                  >
                    Try again
                  </button>
                </div>
              )}

              {/* Empty events */}
              {!isLoading &&
                !loadError &&
                events.length === 0 && (
                  <div className={styles.statusPanel}>
                    <h3>No events available</h3>

                    <p>
                      Create the first cultural event using
                      the form above.
                    </p>
                  </div>
                )}

              {/* No search results */}
              {!isLoading &&
                !loadError &&
                events.length > 0 &&
                filteredEvents.length === 0 && (
                  <div className={styles.statusPanel}>
                    <h3>No matching events found</h3>

                    <p>
                      No events match &quot;{searchQuery}&quot;.
                      Try another event title.
                    </p>

                    <button
                      type="button"
                      className={styles.secondaryButton}
                      onClick={() => setSearchQuery("")}
                    >
                      Clear search
                    </button>
                  </div>
                )}

              {/* Event records */}
              {!isLoading &&
                !loadError &&
                filteredEvents.length > 0 && (
                  <>
                    <div className={styles.eventList}>
                      {currentEvents.map((event) => (
                        <article
                          className={styles.eventCard}
                          key={event.id}
                        >
                          <div className={styles.eventInfo}>
                            <span className={styles.eventLabel}>
                              Cultural event
                            </span>

                            <h3>{event.title}</h3>

                            <div className={styles.eventMeta}>
                              <span>
                                Capacity:{" "}
                                <strong>
                                  {event.capacity.toLocaleString("en-RW")}
                                </strong>
                              </span>

                              <span>
                                Price:{" "}
                                <strong>
                                  {formatPrice(event.price)}
                                </strong>
                              </span>
                            </div>
                          </div>

                          <div className={styles.eventActions}>
                            <Link
                              href={`/events/${encodeURIComponent(event.id)}`}
                              className={styles.viewLink}
                            >
                              View
                            </Link>

                            <button
                              type="button"
                              className={styles.editButton}
                              onClick={() =>
                                handleStartEdit(event)
                              }
                              disabled={
                                isSavingEdit ||
                                deletingEventId === event.id
                              }
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              className={styles.deleteButton}
                              onClick={() =>
                                void handleDeleteEvent(event)
                              }
                              disabled={
                                deletingEventId === event.id ||
                                isSavingEdit
                              }
                            >
                              {deletingEventId === event.id
                                ? "Deleting..."
                                : "Delete"}
                            </button>
                          </div>

                          {/* Edit form */}
                          {editingEventId === event.id && (
                            <form
                              className={styles.editForm}
                              onSubmit={handleSaveEdit}
                            >
                              <h4>Edit event details</h4>

                              <div className={styles.field}>
                                <label
                                  htmlFor={`edit-title-${event.id}`}
                                >
                                  Event title
                                </label>

                                <input
                                  id={`edit-title-${event.id}`}
                                  type="text"
                                  value={editTitle}
                                  onChange={(event) =>
                                    setEditTitle(event.target.value)
                                  }
                                  maxLength={255}
                                  required
                                />
                              </div>

                              <div className={styles.field}>
                                <label
                                  htmlFor={`edit-capacity-${event.id}`}
                                >
                                  Event capacity
                                </label>

                                <input
                                  id={`edit-capacity-${event.id}`}
                                  type="number"
                                  min="1"
                                  step="1"
                                  value={editCapacity}
                                  onChange={(event) =>
                                    setEditCapacity(event.target.value)
                                  }
                                  required
                                />

                                <small>
                                  Capacity cannot be lower than tickets already sold.
                                </small>
                              </div>

                              <div className={styles.field}>
                                <label
                                  htmlFor={`edit-price-${event.id}`}
                                >
                                  Ticket price (RWF)
                                </label>

                                <input
                                  id={`edit-price-${event.id}`}
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={editPrice}
                                  onChange={(event) =>
                                    setEditPrice(event.target.value)
                                  }
                                  required
                                />
                              </div>

                              <div className={styles.formGrid}>
                                <div className={styles.field}>
                                  <label htmlFor={`edit-start-${event.id}`}>
                                    Event start date and time
                                  </label>

                                  <input
                                    id={`edit-start-${event.id}`}
                                    type="datetime-local"
                                    value={editStartDateTime}
                                    onChange={(event) =>
                                      setEditStartDateTime(event.target.value)
                                    }
                                    required
                                    disabled={isSavingEdit}
                                  />

                                  <small>
                                    Time zone: Africa/Kigali (UTC+02:00)
                                  </small>
                                </div>

                                <div className={styles.field}>
                                  <label htmlFor={`edit-end-${event.id}`}>
                                    Event end date and time
                                  </label>

                                  <input
                                    id={`edit-end-${event.id}`}
                                    type="datetime-local"
                                    value={editEndDateTime}
                                    onChange={(event) =>
                                      setEditEndDateTime(event.target.value)
                                    }
                                    required
                                    disabled={isSavingEdit}
                                  />

                                  <small>
                                    Must be later than the start date and time.
                                  </small>
                                </div>
                              </div>

                              <div className={styles.editActions}>
                                <button
                                  type="submit"
                                  className={styles.primaryButton}
                                  disabled={isSavingEdit}
                                >
                                  {isSavingEdit
                                    ? "Saving..."
                                    : "Save changes"}
                                </button>

                                <button
                                  type="button"
                                  className={styles.cancelButton}
                                  onClick={() =>
                                    setEditingEventId(null)
                                  }
                                  disabled={isSavingEdit}
                                >
                                  Cancel
                                </button>
                              </div>
                            </form>
                          )}

                        </article>
                      ))}
                    </div>

                    {/* Pagination */}
                    {totalPages > 1 && (
                      <nav
                        className={styles.pagination}
                        aria-label="Event list pagination"
                      >
                        <p className={styles.paginationInfo}>
                          Showing{" "}
                          <strong>
                            {startIndex + 1}–{endIndex}
                          </strong>{" "}
                          of{" "}
                          <strong>{totalEvents}</strong>{" "}
                          events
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

                          {pageNumbers.map((page, index) =>
                            page === "..." ? (
                              <span
                                key={`ellipsis-${index}`}
                                className={styles.paginationEllipsis}
                                aria-hidden="true"
                              >
                                ...
                              </span>
                            ) : (
                              <button
                                key={page}
                                type="button"
                                className={`${styles.pageButton} ${
                                  safeCurrentPage === page
                                    ? styles.activePage
                                    : ""
                                }`}
                                onClick={() =>
                                  setCurrentPage(page)
                                }
                                disabled={safeCurrentPage === page}
                                aria-label={`Go to page ${page}`}
                                aria-current={
                                  safeCurrentPage === page
                                    ? "page"
                                    : undefined
                                }
                              >
                                {page}
                              </button>
                            )
                          )}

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
          </>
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
  );
}
