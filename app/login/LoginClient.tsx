"use client";

import { Fingerprint } from "lucide-react";
import { securityRequest } from "@/components/securityClient";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { scenarios } from "@/lib/prototype/incident-types";
import type { PublicKeyCredentialCreationOptionsJSON } from "@simplewebauthn/browser";
import PasskeyWelcome from "./PasskeyWelcome";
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

  const [welcome, setWelcome] = useState<PublicKeyCredentialCreationOptionsJSON>();
  const [factor, setFactor] = useState(false);
  const [code, setCode] = useState("");

  async function useKey() {
    setLoading(true);
    setError("");
    try {
      const { startAuthentication } = await import("@simplewebauthn/browser");
      const { options } = await securityRequest("signin");
      const assertion = await startAuthentication({ optionsJSON: options });
      const result = await signIn("credentials", { assertion: JSON.stringify(assertion), redirect: false, callbackUrl });
      if (!result?.ok || result.error) throw new Error();
      router.push(callbackUrl);
      router.refresh();
    } catch {
      setError("Passkey sign-in didn’t finish. Try again or use your password.");
      setLoading(false);
    }
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);

    try {
      let newUserId: string | undefined;
      if (createAccount) {
        const res = await fetch("/api/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, email, password }),
        });

        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.message || "Unable to create account.");

        newUserId = data.user?.id;
        setMessage("Account created. Signing you in…");
      }

      const result = await signIn("credentials", {
        email,
        password,
        code,
        redirect: false,
        callbackUrl,
      });

      if (result?.error === "FactorRequired") {
        setFactor(true);
        setCode("");
        setLoading(false);
        if (code) setError("Use a fresh code. After five failed attempts, wait five minutes.");
        return;
      }
      if (!result?.ok || result.error) {
        throw new Error(createAccount ? "Account created. Please sign in." : "Email or password is incorrect.");
      }

      setPassword("");
      if (newUserId && window.isSecureContext && window.PublicKeyCredential && typeof navigator.credentials?.create === "function") {
        // Prepare options only. The user decides whether to open the device prompt.
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        const data = await securityRequest("welcome", { password, id: newUserId }, controller.signal)
          .catch(() => null).finally(() => clearTimeout(timer));
        if (data?.options) {
          setWelcome(data.options);
          return;
        }
      }
      router.push(callbackUrl);
      router.refresh();
    } catch (err) {
      setMessage("");
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setLoading(false);
    }
  }

  if (welcome) return <PasskeyWelcome options={welcome} onContinue={() => {
    router.replace(callbackUrl);
    router.refresh();
  }} />;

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

      {factor && !createAccount && (
        <label className={styles.field}>
          Authenticator or recovery code
          <input autoComplete="one-time-code" required value={code} onChange={e => setCode(e.target.value.trim())} />
        </label>
      )}

      <button className={styles.submit} disabled={loading} type="submit">
        {loading
          ? createAccount ? "Creating account…" : "Signing in…"
          : createAccount ? "Create account" : "Sign in"}
      </button>

      {!createAccount && (
        <button type="button" disabled={loading} className={styles.passkey} onClick={useKey}>
          <Fingerprint size={20} /> Sign in with a passkey
        </button>
      )}
      {message && <p role="status" className={styles.message}>{message}</p>}
      {error && <p role="alert" className={styles.error}>{error}</p>}

      <p className={styles.switch}>
        {createAccount ? "Already have an account?" : "New to LocksAll?"}{" "}
        <Link
          href={{ pathname: "/login", query: switchQuery }}
          replace
          onClick={() => { setError(""); setMessage(""); setCode(""); setFactor(false); }}
        >
          {createAccount ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </form>
  );
}
