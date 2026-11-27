"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import AuthForm from "@/components/AuthForm";
import styles from "@/components/AuthForm.module.css";

export default function SignupPage() {
  const router = useRouter();

  function handleAuthenticated() {
    router.replace("/");
    router.refresh();
  }

  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <Link href="/" className={styles.brand}>
          <span className={styles.brandMark}>CE</span>
          <span className={styles.brandName}>Cultural Events</span>
        </Link>

        <AuthForm
          mode="signup"
          variant="page"
          onAuthenticated={handleAuthenticated}
        />

        <Link href="/" className={styles.homeLink}>
          ← Back to events
        </Link>
      </div>
    </main>
  );
}
