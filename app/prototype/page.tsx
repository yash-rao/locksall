"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ArrowRight, ChevronRight, History, LockKeyhole, LockKeyholeOpen, NotebookTabs } from "lucide-react";
import { scenarios, type Incident, type Scenario } from "@/lib/prototype/incident-types";
import type { AuditEvent, Card } from "@/lib/prototype/store";
import { Changes } from "./Frost";
import CardDeck from "./CardDeck";
import AccountShell from "../account/AccountShell";
import ui from "../account/account.module.css";
import { useWallet } from "./useWallet";
import { ActiveDrill, Setup } from "./Drill";
import Report from "./Report";
import LockDial from "./LockDial";
import s from "./dashboard.module.css";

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

function Activity({ cards, audit, history, showReport }: {
  cards: Card[]; audit: AuditEvent[]; history: Incident[]; showReport: (drill: Incident) => void;
}) {
  return (
    <section className={ui.panel}>
      {history.length > 0 && (
        <>
          <div className={ui.panelHead}><h2><NotebookTabs size={22} /> Recent drills</h2></div>
          <div className={s.reports}>
            {history.map(item => (
              <button key={item.id} onClick={() => showReport(item)}>
                <span>
                  <strong>{scenarios[item.scenario].title}</strong>
                  <time dateTime={item.startedAt}>{new Date(item.startedAt).toLocaleString()}</time>
                </span>
                <span>Report <ChevronRight size={16} /></span>
              </button>
            ))}
          </div>
        </>
      )}
      <div className={ui.panelHead}><h2><History size={22} /> Activity history</h2></div>
      {!audit.length && <p className={ui.empty}>Start a drill or lock your cards to see the first event here.</p>}
      <div className={s.timeline}>
        {audit.map(event => (
          <article key={event.id}>
            <time dateTime={event.ts}>{new Date(event.ts).toLocaleString()}</time>
            <p>{describeEvent(event, cards)}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function Wallet({ login, initial, admin }: { login: string; initial: Scenario | null; admin: boolean }) {
  const router = useRouter();
  const { changes, haptics, setHaptics, snapshot, run, pending, notice, loadError, busy } = useWallet(login);
  const [focusCard, setFocusCard] = useState<string | null>(null);
  const [setup, setSetup] = useState(initial);
  const [report, setReport] = useState<Incident | null>(null);
  const { cards = [], audit = [], history = [], incident } = snapshot ?? {};
  const current = incident && incident.phase !== "closed" ? incident : null;
  const locked = cards.filter(card => card.status === "BLOCKED").length;

  function dismiss() {
    setFocusCard(null);
    setSetup(null);
    if (initial) router.replace("/prototype", { scroll: false });
  }

  return (
    <AccountShell
      title="Card dashboard"
      subtitle="This is a simulation. Actions here won’t affect real cards or bank accounts."
      dashboardView isAdmin={admin} loading={!snapshot && !loadError}
    >
      {loadError && <p role="alert" className={ui.error}>Card status unavailable. Retrying automatically…</p>}
      {notice && <p role="alert" className={ui.error}>{notice}</p>}
      <Changes.Provider value={changes}>
      {snapshot && (current ? (
        <>
          <ActiveDrill key={current.id} incident={current} busy={busy} pending={pending} run={run}
            showReport={result => { setReport(result); dismiss(); }} />
          <Activity cards={cards} audit={audit} history={history} showReport={setReport} />
        </>
      ) : setup ? (
        <Setup focusCard={focusCard} initial={setup} cards={cards} busy={busy} pending={pending} run={run} dismiss={dismiss} />
      ) : (
        <>
          <section className={s.hero}>
            <div>
              <p className={s.kicker}>Wallet overview</p>
              <h2 aria-live="polite">{locked} of {cards.length} cards locked</h2>
              <p>{!cards.length ? "Add a test card from your account to start a new drill." : locked === cards.length ? "Unlock at least one test card to practice a new drill." :
                "Practice a lost wallet, stolen phone or travel emergency with your test cards."}</p>
              <div className={s.actions}>
                <button className={s.solid} disabled={busy || locked === cards.length} onClick={() => setSetup("wallet")}>
                  Start a drill <ArrowRight size={18} />
                </button>
                <button disabled={busy || locked === cards.length} onClick={() => run("block")}>
                  <LockKeyhole size={17} />{pending === "block" ? "Locking…" : "Lock all cards"}
                </button>
                <button disabled={busy || !locked} onClick={() => run("unblock")}>
                  <LockKeyholeOpen size={17} />{pending === "unblock" ? "Unlocking…" : "Unlock all cards"}
                </button>
              </div>
            </div>
            <LockDial count={locked} total={cards.length} choosing={false} scanning={!!pending} />
          </section>
          <div className={s.columns}>
            <section className={ui.panel}>
              <div className={ui.panelHead}>
                <h2>My cards <span>{cards.length}</span></h2>
                <Link href="/account" className={ui.secondary}>Manage cards</Link>
              </div>
              {!!cards.length && (
                <CardDeck cards={cards} busy={busy} onPractice={id => {
                  setFocusCard(id);
                  setSetup("wallet");
                  window.scrollTo({ top: 0 });
                }} />
              )}
              {!!cards.length && "vibrate" in navigator && (
                <label><input type="checkbox" checked={haptics} onChange={e => setHaptics(e.target.checked)} /> Vibrate on confirmation</label>
              )}
              {!cards.length && <p className={ui.empty}>Add a test card from your account.</p>}
            </section>
            <Activity cards={cards} audit={audit} history={history} showReport={setReport} />
          </div>
        </>
      ))}
      </Changes.Provider>
      {report && (
        <Changes.Provider value={report === incident ? changes : new Set<string>()}>
          <Report incident={report} onClose={() => setReport(null)} />
        </Changes.Provider>
      )}
    </AccountShell>
  );
}

function SessionDashboard() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const scenario = useSearchParams().get("scenario");
  const initial = scenario === "wallet" || scenario === "phone" || scenario === "travel" ? scenario : null;
  const login = "/login?callbackUrl=" + encodeURIComponent(initial ? `/prototype?scenario=${initial}` : "/prototype");

  useEffect(() => {
    if (status === "unauthenticated") router.replace(login);
  }, [login, status, router]);

  return session
    ? <Wallet key={session.user.id} admin={session.user.role === "ADMIN"} initial={initial} login={login} />
    : <p className={ui.empty} role="status">Opening dashboard…</p>;
}

export default function Dashboard() {
  return <Suspense fallback={<p className={ui.empty} role="status">Opening dashboard…</p>}><SessionDashboard /></Suspense>;
}
