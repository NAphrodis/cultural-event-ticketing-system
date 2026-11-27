
"use client";

import Link from "next/link";
import styles from "./SiteFooter.module.css";

const SOCIAL_LINKS = [
  {
    name: "WhatsApp",
    href: "https://wa.me/250792448519?text=Muraho%2C%20ndifuza%20ubufasha%20ku%20bijyanye%20n%27amatike.",
    className: styles.whatsapp,
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="currentColor"
          d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.6 5.95L0 24l6.33-1.66a11.86 11.86 0 0 0 5.73 1.46h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42ZM12.07 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.76.98 1-3.66-.24-.38a9.85 9.85 0 0 1-1.51-5.25c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.9 7c0 5.45-4.44 9.89-9.88 9.89Zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.47-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.07.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z"
        />
      </svg>
    ),
  },

  {
    name: "Facebook",
    href: "https://facebook.com/yourpage",
    className: styles.facebook,
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="currentColor"
          d="M22.675 0h-21.35C.597 0 0 .597 0 1.326v21.348C0 23.403.597 24 1.326 24H12.82v-9.294H9.692v-3.622h3.128V8.413c0-3.1 1.893-4.788 4.659-4.788 1.325 0 2.463.099 2.795.143v3.24l-1.918.001c-1.504 0-1.795.715-1.795 1.763v2.313h3.587l-.467 3.622h-3.12V24h6.116c.73 0 1.323-.597 1.323-1.326V1.326C24 .597 23.403 0 22.675 0Z"
        />
      </svg>
    ),
  },

  {
    name: "Instagram",
    href: "https://instagram.com/yourhandle",
    className: styles.instagram,
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="currentColor"
          d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069ZM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0Zm0 5.838a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324ZM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8Zm6.406-11.845a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881Z"
        />
      </svg>
    ),
  },

  {
    name: "X",
    href: "https://x.com/yourhandle",
    className: styles.x,
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="currentColor"
          d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"
        />
      </svg>
    ),
  },
];

export default function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className={styles.footer}>
      <div className={styles.container}>

        {/* Main Footer Content */}
        <div className={styles.mainRow}>

          {/* Brand / Logo */}
          <Link
            className={styles.brand}
            href="/"
            aria-label="Cultural Events Ticketing System home"
          >
            <span className={styles.brandIcon} aria-hidden="true">
              <svg viewBox="0 0 64 64">
                <path
                  fill="currentColor"
                  d="M8 13a5 5 0 0 1 5-5h38a5 5 0 0 1 5 5v8a7 7 0 0 0 0 14v8a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5v-8a7 7 0 0 0 0-14v-8Z"
                />

                <path
                  d="M24 14v7m0 7v7m0 7v2"
                  stroke="#07131d"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray="2 2"
                />

                <path
                  d="M34 23h12M34 31h12M34 39h8"
                  stroke="#07131d"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
            </span>

            <span className={styles.brandText}>
              <strong>Cultural Events</strong>
              <strong>Ticketing System</strong>
            </span>
          </Link>

          {/* Divider */}
          <div
            className={styles.separator}
            aria-hidden="true"
          />

          {/* Copyright */}
          <p className={styles.copyright}>
            <span>
              © {year} Cultural Events
            </span>

            <span>
              Ticketing System. All Rights Reserved.
            </span>
          </p>

          {/* Divider */}
          <div
            className={styles.separator}
            aria-hidden="true"
          />

          {/* Social Media */}
          <nav
            className={styles.socials}
            aria-label="Social media links"
          >
            {SOCIAL_LINKS.map((item) => (
              <a
                key={item.name}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Visit us on ${item.name}`}
                title={item.name}
                className={`${styles.socialButton} ${item.className}`}
              >
                {item.icon}
              </a>
            ))}
          </nav>

        </div>

        {/* Footer Tagline */}
        <div className={styles.taglineRow}>

          <span
            className={styles.taglineLine}
            aria-hidden="true"
          />

          <p className={styles.tagline}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M12 21.35 10.55 20C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09A6 6 0 0 1 16.5 3C19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.51L12 21.35Z"
              />
            </svg>

            <span>
              Connecting People Through Culture and Events
            </span>
          </p>

          <span
            className={styles.taglineLine}
            aria-hidden="true"
          />

        </div>

      </div>
    </footer>
  );
}
