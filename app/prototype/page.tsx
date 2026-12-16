"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { History, LockKeyhole, LockKeyholeOpen } from "lucide-react";
import type { AuditEvent, Card } from "@/lib/prototype/store";
import AccountShell, { MaskedCard } from "../account/AccountShell";
import ui from "../account/account.module.css";
import s from "./dashboard.module.css";

type Snapshot = { cards: Card[]; audit: AuditEvent[] };
type Action = "block" | "unblock";

const login = "/login?callbackUrl=/prototype";

function describeEvent(event: AuditEvent, cards: Card[]) {
  if (event.type === "BLOCK_ALL_REQUESTED") return "Requested a lock on all cards.";
  if (event.type === "UNBLOCK_ALL_REQUESTED") return "Requested an unlock on all cards.";
  if (event.type === "REQUEST_COMPLETED") return "Finished checking bank responses.";
  const card = cards.find(c => event.message.includes(c.id));
  if (card) {
    const name = `${card.label} •••• ${card.last4}`;
    if (event.type === "CARD_BLOCKED") return `Locked ${name}`;
    if (event.type === "CARD_UNBLOCKED") return `Unlocked ${name}`;
    if (event.type === "REQUEST_FAILED") return `No response for ${name}`;
  }
  return event.message;
}

export default function Dashboard() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (status === "unauthenticated") router.replace(login);
    if (status !== "authenticated" || action) return;

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;

    async function refresh() {
      try {
        const response = await fetch("/api/prototype/state", { signal: controller.signal });
        if (response.status === 401) {
          router.replace(login);
          return;
        }
        if (!response.ok) throw new Error();
        const data = await response.json();
        setSnapshot(data.state);
        setLoadError(false);
      } catch {
        if (controller.signal.aborted) return;
        setLoadError(true);
      }
      if (!controller.signal.aborted) timer = setTimeout(refresh, 10000);
    }

    refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [action, status, router]);

  async function act(next: Action) {
    setAction(next);
    setNotice("");
    try {
      const response = await fetch(`/api/prototype/${next}-all`, { method: "POST" });
      if (response.status === 401) {
        router.replace(login);
        return;
      }
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (!result.ok) setNotice("Some simulated banks didn’t respond. Review each status and try again.");
    } catch {
      setNotice("Couldn’t confirm the request. Check your card statuses before trying again.");
    } finally {
      // Restarting the refresh effect pulls the latest issuer responses immediately.
      setAction(null);
    }
  }

  const cards = snapshot?.cards ?? [];
  const audit = snapshot?.audit ?? [];
  const locked = cards.filter(card => card.status === "BLOCKED").length;
  const busy = !!action || loadError;

  return (
    <AccountShell
      title="Card dashboard"
      subtitle="This is a simulation. Actions here won’t affect real cards or bank accounts."
      dashboardView
      isAdmin={session?.user?.role === "ADMIN"}
      loading={!session || (!snapshot && !loadError)}
    >
      {loadError && <p role="alert" className={ui.error}>Card status unavailable. Retrying automatically…</p>}
      {notice && <p role="alert" className={ui.error}>{notice}</p>}
      {snapshot && (
        <>
          <section className={s.controls}>
            <div aria-live="polite">
              <h2>{locked} of {cards.length} cards locked</h2>
              <p>{cards.length - locked} active · {audit.length} recent events</p>
            </div>
            <div className={s.buttons}>
              <button disabled={busy || locked === cards.length} onClick={() => act("block")}>
                <LockKeyhole size={17} />{action === "block" ? "Locking…" : "Lock all cards"}
              </button>
              <button disabled={busy || locked === 0} onClick={() => act("unblock")}>
                <LockKeyholeOpen size={17} />{action === "unblock" ? "Unlocking…" : "Unlock all cards"}
              </button>
            </div>
          </section>
          <div className={s.columns}>
            <section className={ui.panel}>
              <div className={ui.panelHead}>
                <h2>My cards <span>{cards.length}</span></h2>
                <Link href="/account" className={ui.secondary}>Manage cards</Link>
              </div>
              {cards.map(card => (
                <article key={card.id} className={ui.cardRow}><MaskedCard {...card} /></article>
              ))}
              {!cards.length && <p className={ui.empty}>Add a test card from your account.</p>}
            </section>
            <section className={ui.panel}>
              <div className={ui.panelHead}><h2><History size={22} /> Activity history</h2></div>
              {!audit.length && <p className={ui.empty}>Lock your cards to see the first event here.</p>}
              <div className={s.timeline}>
                {audit.map(event => (
                  <article key={event.id}>
                    <time dateTime={event.ts}>{new Date(event.ts).toLocaleString()}</time>
                    <p>{describeEvent(event, cards)}</p>
                  </article>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
    </AccountShell>
  );
}
