import { useState } from "react";
import { ArrowRight, CircleCheck } from "lucide-react";
import s from "./page.module.css";

export default function EarlyAccess() {
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get("email");
    setStatus("saving");
    try {
      const result = await fetch("/api/early-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      setStatus(result.ok ? "saved" : "error");
    } catch {
      setStatus("error");
    }
  }

  return (
    <section id="early-access" className={s.access}>
      <div className={s.wrap}>
        <div>
          <h2 className={s.heading}>Get early access</h2>
          <p>Join the list for product updates and new releases.</p>
        </div>
        {status === "saved" ? (
          <p role="status"><CircleCheck /> You’re on the early access list.</p>
        ) : (
          <form onSubmit={submit}>
            <div>
              <input type="email" autoComplete="email" name="email" aria-label="Email address" placeholder="Your email address" required />
              <button className={s.button} disabled={status === "saving"}>
                {status === "saving" ? "Joining…" : "Join the list"} <ArrowRight size={18} />
              </button>
            </div>
            {status === "error" && <p role="alert">We couldn’t save your email. Check the address and try again.</p>}
          </form>
        )}
      </div>
    </section>
  );
}
