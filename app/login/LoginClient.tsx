"use client";

import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { scenarios } from "@/lib/prototype/incident-types";
import PasswordField from "./PasswordField";
import styles from "./LoginClient.module.css";

const returnPaths = new Set(["/", "/account", "/admin", "/prototype",
  ...Object.keys(scenarios).map(key => `/prototype?scenario=${key}`),
]);

export default function LoginClient() {
  const router = useRouter();
  const params = useSearchParams();
  const requestedPath = params.get("callbackUrl") ?? "";
  const callbackUrl = returnPaths.has(requestedPath) ? requestedPath : "/prototype";
  const createAccount = params.get("mode") === "signup";
  const switchQuery = {
    ...(!createAccount && { mode: "signup" }),
    ...(callbackUrl !== "/prototype" && { callbackUrl }),
  };

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);

    try {
      if (createAccount) {
        const res = await fetch("/api/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, email, password }),
        });

        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.message || "Unable to create account.");

        setMessage("Account created. Signing you in…");
      }

      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
        callbackUrl,
      });

      if (!result?.ok) {
        throw new Error(createAccount ? "Account created. Please sign in." : "Email or password is incorrect.");
      }

      router.push(callbackUrl);
      router.refresh();
    } catch (err) {
      setMessage("");
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setLoading(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={onSubmit}>
      <div className={styles.heading}>
        <h1>{createAccount ? "Create your account" : "Welcome back"}</h1>
        <p>
          {createAccount ? "Get started with the LocksAll prototype." : "Sign in to your LocksAll account."}
        </p>
      </div>

      {createAccount && (
        <label className={styles.field}>
          <span>Name <span className={styles.optional}>(optional)</span></span>
          <input
            type="text"
            name="name"
            placeholder="Your name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="name"
          />
        </label>
      )}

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

      <PasswordField
        key={createAccount ? "signup" : "signin"}
        value={password}
        onChange={setPassword}
        newPassword={createAccount}
      />

      <button className={styles.submit} disabled={loading} type="submit">
        {loading
          ? createAccount ? "Creating account…" : "Signing in…"
          : createAccount ? "Create account" : "Sign in"}
      </button>

      {message && <p role="status" className={styles.message}>{message}</p>}
      {error && <p role="alert" className={styles.error}>{error}</p>}

      <p className={styles.switch}>
        {createAccount ? "Already have an account?" : "New to LocksAll?"}{" "}
        <Link
          href={{ pathname: "/login", query: switchQuery }}
          replace
          onClick={() => { setError(""); setMessage(""); }}
        >
          {createAccount ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </form>
  );
}
