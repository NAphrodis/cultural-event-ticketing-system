
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOutCurrentUser } from "@/lib/supabase";
import styles from "./OrganiserSidebar.module.css";

const navigationItems = [
  {
    label: "Dashboard",
    href: "/organiser",
    icon: "▦",
  },
  {
    label: "Manage Events",
    href: "/organiser/events",
    icon: "▣",
  },
  {
    label: "Gate Scanner",
    href: "/scan",
    icon: "⌗",
  },
];

export default function OrganiserSidebar() {
  const pathname = usePathname();
  const router = useRouter();

  async function handleSignOut() {
    try {
      await signOutCurrentUser();
      router.replace("/");
      router.refresh();
    } catch (error) {
      console.error("Sign out failed:", error);
    }
  }

  return (
    <aside className={styles.sidebar}>
      <div className={styles.brand}>
        <div className={styles.brandIcon}>F</div>
        <div>
          <h2>FlowFest</h2>
          <span>EVENT MANAGEMENT</span>
        </div>
      </div>

      <div className={styles.sectionLabel}>WORKSPACE</div>

      <nav className={styles.navigation}>
        {navigationItems.map((item) => {
          const isActive =
            item.href === "/organiser"
              ? pathname === "/organiser"
              : pathname === item.href ||
                pathname.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`${styles.navLink} ${
                isActive ? styles.active : ""
              }`}
            >
              <span className={styles.navIcon}>{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className={styles.sidebarFooter}>
        <button
          type="button"
          className={styles.signOutButton}
          onClick={handleSignOut}
        >
          <span className={styles.navIcon}>↪</span>
          <span>Sign Out</span>
        </button>

        <div className={styles.footerText}>
          <span>FlowFest</span>
          <span>Organiser Workspace</span>
        </div>
      </div>
    </aside>
  );
}
