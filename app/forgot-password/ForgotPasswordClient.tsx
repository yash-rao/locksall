"use client";

import Link from "next/link";
import { useState } from "react";
import styles from "../login/LoginClient.module.css";

export default function ForgotPasswordClient() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [resetUrl, setResetUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setResetUrl(null);
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/password/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message || "Unable to start password reset.");

      setMessage(data?.message || "If an account exists for that email, a reset link has been sent.");
      setResetUrl(data?.resetUrl || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={onSubmit}>
      <div className={styles.heading}>
        <h1>Forgot password?</h1>
        <p>Enter your account email to get a reset link. The link expires in 30 minutes.</p>
      </div>

      <label className={styles.field}>
        <span>Email address</span>
        <input
          type="email"
          name="email"
          required
          placeholder="you@example.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
        />
      </label>

      <button className={styles.submit} disabled={loading} type="submit">
        {loading ? "Sending reset link…" : "Send reset link"}
      </button>

      {message && <p role="status" className={styles.message}>{message}</p>}
      {resetUrl && <Link href={resetUrl}>Open test reset link</Link>}
      {error && <p role="alert" className={styles.error}>{error}</p>}

      <p className={styles.switch}><Link href="/login">Back to sign in</Link></p>
    </form>
  );
}
