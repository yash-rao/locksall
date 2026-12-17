import { useEffect, useRef, useState } from "react";
import { Check, Fingerprint } from "lucide-react";
import { startRegistration, type PublicKeyCredentialCreationOptionsJSON } from "@simplewebauthn/browser";
import { securityRequest } from "@/components/securityClient";
import styles from "./LoginClient.module.css";

type Props = {
  options: PublicKeyCredentialCreationOptionsJSON;
  onContinue: () => void;
};

export default function PasskeyWelcome({ options, onContinue }: Props) {
  const [state, setState] = useState<"ready" | "waiting" | "saved" | "failed" | "expired">("ready");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
    const timer = setTimeout(() => setState(s => s === "ready" ? "expired" : s), 110000);
    return () => clearTimeout(timer);
  }, []);

  async function save() {
    setState("waiting");
    try {
      // Start directly in the click handler so browsers retain user activation.
      const credential = await startRegistration({ optionsJSON: options });
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      await securityRequest("welcome-save", { credential }, controller.signal).finally(() => clearTimeout(timer));
      setState("saved");
    } catch {
      setState("failed");
    }
  }

  const waiting = state === "waiting";
  const saved = state === "saved";
  return (
    <section className={styles.form} aria-labelledby="welcome-title">
      <div className={styles.keyIcon} aria-hidden>{saved ? <Check size={36} /> : <Fingerprint size={38} />}</div>
      <div className={styles.heading} aria-live="polite">
        <h1 id="welcome-title" tabIndex={-1} ref={heading}>
          {saved ? "Passkey saved" : state === "failed" ? "Setup didn’t finish" :
            state === "expired" ? "Setup timed out" : "Save a passkey?"}
        </h1>
        {saved ? <p>Next time, choose “Sign in with a passkey” and confirm on your device.</p> :
          state === "ready" || waiting ? <>
            <p>You’re signed in. Next time, use your face, fingerprint or device PIN instead of typing your password.</p>
            <p>Your device handles verification. LocksAll never receives your biometric data.</p>
          </> : <p>You’re still signed in. You can manage passkeys later in My account → Account security.</p>}
      </div>
      {state === "ready" || waiting ? <>
        <button className={styles.submit} disabled={waiting} onClick={save}>
          {waiting ? "Waiting for your device…" : "Save passkey"}
        </button>
        <button className={styles.passkey} disabled={waiting} onClick={onContinue}>Not now</button>
        <p className={styles.later}>You can add one later in Account security.</p>
      </> : <button className={styles.submit} onClick={onContinue}>Continue</button>}
    </section>
  );
}
