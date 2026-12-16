import { useEffect, useState } from "react";
import { Fingerprint, Laptop, ShieldCheck, Smartphone } from "lucide-react";
import { securityRequest } from "@/components/securityClient";
import ui from "./account.module.css";
import s from "./security.module.css";

type State = {
  available: boolean;
  current: string;
  remaining: number | null;
  keys: { id: string; rpId: string; createdAt: string }[];
  sessions: { id: string; device: string; method: string; createdAt: string }[];
};
const actions = {
  save: "Add passkey", remove: "Remove passkey", setup: "Set up authenticator",
  enable: "Verify and enable", disable: "Turn off two-step sign-in",
};
type Action = keyof typeof actions;

async function load(): Promise<State> {
  const response = await fetch("/api/security", { cache: "no-store" });
  if (!response.ok) throw new Error("Refresh to load security settings.");
  return response.json();
}

export default function Security() {
  const [data, setData] = useState<State>();
  const [task, setTask] = useState<{ action: Action; id?: string }>();
  const [secret, setSecret] = useState("");
  const [codes, setCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    load().then(result => { if (active) setData(result); })
      .catch(() => { if (active) setError("Refresh to load security settings."); });
    return () => { active = false; };
  }, []);

  function choose(action?: Action, id?: string) {
    setError("");
    setMessage("");
    setSecret("");
    setTask(action ? { action, id } : undefined);
  }

  async function run(action: Action | "revoke", id?: string, form?: FormData) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      let credential;
      if (action === "save") {
        const { startRegistration } = await import("@simplewebauthn/browser");
        const { options } = await securityRequest("register", { password: form?.get("password") });
        credential = await startRegistration({ optionsJSON: options });
      }
      const result = await securityRequest(action, {
        id, credential, password: form?.get("password"), code: form?.get("code"),
      });
      if (result.secret) {
        setSecret(result.secret);
        setTask({ action: "enable" });
        return;
      }
      choose();
      setCodes(result.codes || []);
      setMessage(result.message);
      setData(await load());
    } catch (err) {
      setError(err instanceof DOMException ? "Passkey setup didn’t finish. Please try again."
        : err instanceof Error ? err.message : "Refresh and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (data && !data.available) return null;
  const enabled = data && data.remaining !== null;
  return (
    <section className={ui.panel + " " + s.security} aria-label="Account security">
      <div className={ui.panelHead}><h2><ShieldCheck /> Account security</h2></div>
      {error && <p role="alert" className={ui.error}>{error}</p>}
      {message && <p role="status" className={ui.message}>{message}</p>}
      {codes.length > 0 ? (
        <div>
          <h3>Save your recovery codes</h3>
          <p>These codes are shown once. Store them somewhere safe. Each replaces one authenticator code.</p>
          <pre>{codes.join("\n")}</pre>
          <button className={ui.primary} onClick={() => setCodes([])}>I saved my codes</button>
        </div>
      ) : task ? (
        <form onSubmit={event => {
          event.preventDefault();
          void run(task.action, task.id, new FormData(event.currentTarget));
        }}>
          <h3>{actions[task.action]}</h3>
          {task.action === "remove" && <p>Remove passkey ending in {task.id?.slice(-6)} and end other passkey sessions?</p>}
          {task.action === "enable" && <>
            <p>Add a time-based key to your authenticator app using this setup key. Enter its six-digit code within ten minutes. Enabling it signs out other devices.</p>
            <code>{secret}</code>
          </>}
          <label>Current password<input name="password" type="password" autoComplete="current-password" required /></label>
          {(enabled || task.action === "enable") &&
            <label>{enabled ? "Authenticator or recovery code" : "Six-digit code"}
              <input name="code" autoComplete="one-time-code" required />
            </label>}
          <div className={s.buttons}>
            <button className={ui.primary} disabled={busy}>{busy ? "Verifying…" : actions[task.action]}</button>
            <button type="button" className={ui.secondary} disabled={busy} onClick={() => choose()}>Cancel</button>
          </div>
        </form>
      ) : data && <>
        <div className={s.row}>
          <div><h3><Fingerprint /> Passkeys</h3><p>Sign in with your device PIN, fingerprint or face. Keep your password for recovery.</p></div>
          <button className={ui.secondary} disabled={busy} onClick={() => choose("save")}>Add passkey</button>
        </div>
        {data.keys.map(key => (
          <div className={s.row} key={key.id}>
            <div>{key.rpId} · …{key.id.slice(-6)}<p>Added {new Date(key.createdAt).toLocaleString()}</p></div>
            <button className={ui.secondary} disabled={busy} onClick={() => choose("remove", key.id)}>Remove passkey</button>
          </div>
        ))}
        <div className={s.row}>
          <div><h3><Smartphone /> Two-step sign-in · {enabled ? "On" : "Off"}</h3>
            <p>Require an authenticator code with your password. Passkeys use device verification.</p>
            {enabled && <p>{data.remaining} recovery codes left</p>}
          </div>
          <button className={ui.secondary} disabled={busy} onClick={() => choose(enabled ? "disable" : "setup")}>
            {enabled ? "Turn off" : "Set up authenticator"}
          </button>
        </div>
        <h3><Laptop /> Active sessions</h3>
        {data.sessions.map(session => (
          <div className={s.row} key={session.id}>
            <div>{session.device}<p>{session.method} · Signed in {new Date(session.createdAt).toLocaleString()}</p></div>
            {session.id === data.current ? <strong>This session</strong> :
              <button disabled={busy} className={ui.secondary} onClick={() => run("revoke", session.id)}>Sign out device</button>}
          </div>
        ))}
      </>}
    </section>
  );
}
