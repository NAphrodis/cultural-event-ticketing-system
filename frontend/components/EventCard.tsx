
import Image from "next/image";
import Link from "next/link";

import styles from "./EventCard.module.css";

import { getEventImage } from "@/lib/event-images";

export interface EventSummary {
  id: string;
  title: string;
  capacity: number;
  price: string | number;
  start_datetime: string;
  end_datetime: string;
  image_url?: string | null;
}

interface EventCardProps {
  event: EventSummary;
}

/**
 * Formats ticket prices in Rwandan Francs.
 */
function formatPrice(price: string | number): string {
  if (typeof price === "string" && price.trim() === "") {
    return "Price unavailable";
  }

  const amount = Number(price);

  if (!Number.isFinite(amount) || amount < 0) {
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
 * Formats event dates using Rwanda's timezone.
 */
function formatEventDate(value: string): string | null {
  const date = new Date(value);

  if (!value || Number.isNaN(date.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat("en-RW", {
    timeZone: "Africa/Kigali",
    dateStyle: "medium",
  }).format(date);
}

/**
 * Displays a single date or an event date range.
 */
function formatEventDateRange(
  startValue: string,
  endValue: string
): string {
  const startDate = formatEventDate(startValue);
  const endDate = formatEventDate(endValue);

  if (!startDate && !endDate) {
    return "Date unavailable";
  }

  if (!startDate) {
    return `Ends ${endDate}`;
  }

  if (!endDate || startDate === endDate) {
    return startDate;
  }

  return `${startDate} – ${endDate}`;
}

export default function EventCard({ event }: EventCardProps) {
  const fallbackImage = getEventImage(event.id);

  const imageSrc = event.image_url?.trim() || fallbackImage.src;

  const imageAlt = event.image_url?.trim()
    ? `${event.title} event image`
    : fallbackImage.alt;

  const eventUrl = `/events/${encodeURIComponent(event.id)}`;

  const formattedPrice = formatPrice(event.price);

  const formattedDate = formatEventDateRange(
    event.start_datetime,
    event.end_datetime
  );

  return (
    <article className={styles.card}>
      {/* Event image */}
      <Link
        href={eventUrl}
        className={styles.imageLink}
        aria-label={`View details for ${event.title}`}
      >
        <div className={styles.imageFrame}>
          <Image
            src={imageSrc}
            alt={imageAlt}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
            className={styles.image}
          />

          <span className={styles.imageBadge}>
            Cultural experience
          </span>
        </div>
      </Link>

      {/* Event information */}
      <div className={styles.content}>
        <div className={styles.meta}>
          <span className={styles.category}>
            Cultural event
          </span>

          <span className={styles.capacity}>
            <span>Capacity</span>

            <strong>
              {Number.isFinite(event.capacity)
                ? event.capacity.toLocaleString("en-RW")
                : "N/A"}
            </strong>
          </span>
        </div>

        {/* Event title */}
        <h3 className={styles.title}>
          <Link
            href={eventUrl}
            className={styles.titleLink}
          >
            {event.title}
          </Link>
        </h3>

        {/* Event dates */}
        <p className={styles.eventDate}>
          <span aria-hidden="true">📅</span>
          <span>{formattedDate}</span>
        </p>

        {/* Event description */}
        <p className={styles.description}>
          Discover this cultural experience and explore
          its event details.
        </p>

        {/* Price and action */}
        <div className={styles.bottom}>
          <div className={styles.priceBlock}>
            <span className={styles.priceLabel}>
              Ticket price
            </span>

            <strong className={styles.price}>
              {formattedPrice}
            </strong>

            <span className={styles.priceNote}>
              Per ticket
            </span>
          </div>

          <Link
            href={eventUrl}
            className={styles.detailsButton}
            aria-label={`View event details for ${event.title}`}
          >
            View details
            <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </article>
  );
}
