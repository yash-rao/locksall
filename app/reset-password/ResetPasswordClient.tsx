"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import PasswordField from "../login/PasswordField";
import styles from "../login/LoginClient.module.css";

export default function ResetPasswordClient() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token") || "";

  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message || "Unable to reset password.");

      setMessage(data?.message || "Password updated. You can sign in now.");
      setPassword("");
      setTimeout(() => router.push("/login"), 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={onSubmit}>
      <div className={styles.heading}>
        <h1>Reset password</h1>
        <p>
          {token
            ? "Resetting your password signs out every device and removes passkeys. Keep your authenticator or a recovery code if two-step sign-in is on."
            : "This reset link is incomplete. Request a new link to continue."}
        </p>
      </div>

      {token && (
        <>
          <PasswordField value={password} onChange={setPassword} newPassword />
          <button className={styles.submit} disabled={loading || !!message} type="submit">
            {loading ? "Updating password…" : "Update password"}
          </button>
        </>
      )}

      {message && <p role="status" className={styles.message}>{message}</p>}
      {error && <p role="alert" className={styles.error}>{error}</p>}

      <p className={styles.switch}>
        <Link href="/forgot-password">Request a new reset link</Link>
      </p>
    </form>
  );
}
