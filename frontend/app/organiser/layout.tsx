
"use client";

import {
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { User } from "@supabase/supabase-js";

import OrganiserSidebar from "@/components/OrganiserSidebar";
import ProfileMenu from "@/components/ProfileMenu";

import {
  getCurrentSession,
  subscribeToAuthChanges,
} from "@/lib/supabase";

import styles from "./layout.module.css";

interface OrganiserLayoutProps {
  children: ReactNode;
}

export default function OrganiserLayout({
  children,
}: OrganiserLayoutProps) {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    let active = true;

    const subscription = subscribeToAuthChanges(
      (_event, session) => {
        setUser(session?.user ?? null);
      }
    );

    void getCurrentSession()
      .then((session) => {
        if (active) {
          setUser(session?.user ?? null);
        }
      })
      .catch((error: unknown) => {
        console.error(
          "Unable to retrieve organiser session:",
          error
        );
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  return (
    <div className={styles.workspace}>
      <OrganiserSidebar />

      <div className={styles.mainColumn}>
        <header className={styles.topbar}>
          <div className={styles.topbarTitle}>
            <span>FLOWFEST WORKSPACE</span>
            <h1>Organiser Portal</h1>
          </div>

          <div className={styles.topbarActions}>
            <span className={styles.accountLabel}>
              Organiser Account
            </span>

            {user && (
              <ProfileMenu
                user={user}
                onUserUpdated={setUser}
              />
            )}
          </div>
        </header>

        <main className={styles.content}>
          {children}
        </main>
      </div>
    </div>
  );
}
