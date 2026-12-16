import { useEffect, useRef, useState } from "react";
import {
  Check, CircleCheck, LockKeyhole, LockKeyholeOpen, Plane, RotateCw,
  ShieldCheck, Smartphone, Timer, TriangleAlert, Wallet, X,
} from "lucide-react";
import {
  MAX_INCIDENT_CARDS, scenarios, type Incident, type IncidentCard, type Scenario,
} from "@/lib/prototype/incident-types";
import type { Card } from "@/lib/prototype/store";
import { MaskedCard } from "../account/AccountShell";
import ui from "../account/account.module.css";
import type { useWallet } from "./useWallet";
import Frost from "./Frost";
import frost from "./frost.module.css";
import s from "./dashboard.module.css";
import LockDial from "./LockDial";

type Controls = Pick<ReturnType<typeof useWallet>, "run" | "busy" | "pending">;
const options = [
  { key: "wallet", Icon: Wallet },
  { key: "phone", Icon: Smartphone },
  { key: "travel", Icon: Plane },
] as const;

export function Setup({ cards, focusCard, initial, dismiss, busy, run, pending }: Controls & {
  cards: Card[]; focusCard: string | null; initial: Scenario; dismiss: () => void;
}) {
  const [scenario, setScenario] = useState(initial);
  const [selected, setSelected] = useState(() => focusCard ? [focusCard] : cards.filter(c => c.status === "ACTIVE")
    .slice(0, MAX_INCIDENT_CARDS).map(c => c.id));
  const chosen = cards.filter(card => selected.includes(card.id));
  const active = chosen.filter(card => card.status === "ACTIVE").length;
  const starting = typeof pending === "object" && pending?.action === "start";

  async function start() {
    const result = await run({
      action: "start", scenario, requestId: crypto.randomUUID(), cardIds: chosen.map(card => card.id),
    });
    if (result) dismiss();
  }

  return (
    <>
      <section className={s.hero}>
        <div>
          <p className={s.kicker}>Guided drill</p>
          <h2>What happened?</h2>
          <p>Choose a scenario, then pick the cards you want to protect.</p>
          <div className={s.actions} role="group" aria-label="Scenario">
            {options.map(({ key, Icon }) => (
              <button key={key} aria-pressed={scenario === key} disabled={busy} onClick={() => setScenario(key)}>
                <Icon size={18} />{scenarios[key].title}
              </button>
            ))}
          </div>
        </div>
        <LockDial choosing count={chosen.length} total={cards.length} scanning={starting} />
      </section>
      <div className={s.columns}>
        <section className={ui.panel}>
          <div className={ui.panelHead}>
            <h2>Choose cards <span>{chosen.length}</span></h2>
            <button className={ui.secondary} onClick={dismiss} disabled={busy}>Cancel</button>
          </div>
          {cards.length > MAX_INCIDENT_CARDS && <p className={s.hint}>Choose up to {MAX_INCIDENT_CARDS} cards per drill.</p>}
          {cards.map(card => {
            const checked = selected.includes(card.id);
            return (
              <button key={card.id} type="button" className={s.pick} aria-pressed={checked}
                disabled={busy || (!checked && chosen.length >= MAX_INCIDENT_CARDS)}
                onClick={() => setSelected(checked ? selected.filter(id => id !== card.id) : [...chosen.map(c => c.id), card.id])}>
                <span aria-hidden="true">{checked && <Check size={16} />}</span>
                <MaskedCard {...card} />
              </button>
            );
          })}
          {!active && <p className={s.hint}>Choose at least one active card to start.</p>}
          <button className={ui.primary} disabled={busy || !active} onClick={start}>
            <LockKeyhole size={18} />{starting ? "Checking bank responses…" : `Start drill & lock ${active} card${active === 1 ? "" : "s"}`}
          </button>
          <p className={s.hint}>Cards locked before this drill will stay locked through recovery.</p>
        </section>
        <section className={ui.panel} aria-live="polite">
          <div className={ui.panelHead}><h2><ShieldCheck size={22} /> Recovery plan</h2></div>
          <p className={s.hint}>After the simulated banks respond, you’ll practice these steps. Your progress is saved as you go.</p>
          <ol key={scenario} className={s.steps}>
            {scenarios[scenario].steps.map((step, index) => (
              <li key={step}><span>{index + 1}</span>{step}</li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}

function Elapsed({ start }: { start: string }) {
  const [elapsed, setElapsed] = useState(() => Date.now() - Date.parse(start));
  useEffect(() => {
    const timer = setInterval(() => setElapsed(Date.now() - Date.parse(start)), 1000);
    return () => clearInterval(timer);
  }, [start]);

  const seconds = Math.max(0, Math.floor(elapsed / 1000));
  return <span className={s.timer}><Timer size={16} />{Math.floor(seconds / 60)}m {seconds % 60}s elapsed</span>;
}

function needsRetry(card: IncidentCard) {
  return card.status === "lock_failed" || card.status === "restore_failed";
}

const cardStatus = {
  locked: "Locked",
  preserved: "Already locked",
  lock_failed: "Still active",
  restored: "Restored",
  restore_failed: "Still locked",
};

function Confirmation({ recover, count, onConfirm, onCancel }: {
  recover: boolean; count: number; onConfirm: () => void; onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog className={s.confirm} ref={ref} aria-labelledby="confirm-title" onCancel={onCancel}>
      <button onClick={onCancel} aria-label="Cancel"><X size={21} /></button>
      {recover ? <LockKeyholeOpen size={27} /> : <LockKeyhole size={27} />}
      <h2 id="confirm-title">{recover ? `Unlock ${count} card${count === 1 ? "" : "s"}?` : "End this drill?"}</h2>
      <p>{recover
        ? "Confirm it’s safe to unlock these simulated cards. Cards locked before the drill won’t change."
        : "This will save the report and keep every test card in its current state. You can still manage cards from your account."}</p>
      <button className={ui.primary} onClick={onConfirm}>{recover ? "Confirm recovery" : "End drill and keep statuses"}</button>
      <button className={ui.secondary} onClick={onCancel}>Go back</button>
    </dialog>
  );
}

export function ActiveDrill({ incident, busy, run, pending, showReport }: Controls & {
  incident: Incident; showReport: (drill: Incident) => void;
}) {
  const [confirm, setConfirm] = useState<"recover" | "close" | null>(null);
  const { id, revision, checklist, cards, scenario, phase } = incident;
  const details = scenarios[scenario];
  const recovery = phase === "recover";
  const completed = checklist.filter(Boolean).length;
  const failed = cards.filter(needsRetry).length;
  const locked = cards.filter(card => card.status === "locked" || card.status === "preserved" || card.status === "restore_failed").length;
  const activeAction = typeof pending === "object" ? pending?.action : undefined;
  const scanning = activeAction === "recover" || activeAction === "retry";

  async function submit(action: "recover" | "retry" | "close") {
    setConfirm(null);
    const result = await run({ id, revision, action });
    if (result?.incident?.phase === "closed") showReport(result.incident);
  }

  return (
    <>
      <section className={s.hero}>
        <div>
          <p className={s.kicker}>{details.title} drill <Elapsed start={incident.startedAt} /></p>
          <h2 aria-live="polite">{scanning ? "Checking responses…" :
            failed ? `${failed} bank response${failed === 1 ? "" : "s"} missing` : "All selected cards locked"}</h2>
          <p>{failed ? `Retry the ${recovery ? "unlock" : "lock"} request for just the cards that timed out.`
            : "Review the checklist before you restore access. You can leave and resume this drill later."}</p>
          <div className={s.actions}>
            {!!failed && <button className={s.solid} disabled={busy} onClick={() => submit("retry")}>
              <RotateCw size={17} />{scanning ? "Retrying…" : `Retry ${failed} failed request${failed === 1 ? "" : "s"}`}
            </button>}
            <button disabled={busy} onClick={() => setConfirm("close")}>{recovery ? "End with current statuses" : "End without unlocking"}</button>
          </div>
        </div>
        <LockDial count={locked} total={cards.length} choosing={false} scanning={scanning} />
      </section>
      <div className={s.columns}>
        <section className={ui.panel}>
          <div className={ui.panelHead}><h2>Bank responses <span>{cards.length}</span></h2></div>
          {cards.map(card => {
            const failed = needsRetry(card);
            const waiting = (activeAction === "retry" && failed) || (activeAction === "recover" && card.status === "locked");
            return (
              <article key={card.id} className={`${s.response} ${frost.surface}`} data-failed={failed} data-waiting={waiting}>
                <Frost id={card.id} locked={card.status === "locked" || card.status === "preserved"} />
                {failed ? <TriangleAlert size={20} /> : <CircleCheck size={20} />}
                <div>
                  <strong>{card.label} •••• {card.last4}</strong>
                  <p>{card.status === "preserved" ? "No request needed" :
                    `${failed ? "Timeout · " : ""}${card.latencyMs} ms · ${card.attempts} attempt${card.attempts === 1 ? "" : "s"}`}</p>
                </div>
                <span key={card.status}>{waiting ? "Waiting…" : cardStatus[card.status]}</span>
              </article>
            );
          })}
        </section>
        <section className={ui.panel}>
          <div className={ui.panelHead}><h2>Recovery checklist <span>{completed} / {checklist.length}</span></h2></div>
          <div className={s.progress}><div style={{ width: `${completed / checklist.length * 100}%` }} /></div>
          {details.steps.map((step, index) => (
            <label key={step} className={s.check}>
              <input type="checkbox" disabled={busy || recovery} checked={checklist[index]}
                onChange={event => run({ action: "check", id, revision, index, checked: event.target.checked })} />
              {step}
            </label>
          ))}
          <button className={ui.primary} disabled={busy || completed !== checklist.length || !!failed || recovery}
            onClick={() => setConfirm("recover")}>
            <LockKeyholeOpen size={18} />{activeAction === "recover" ? "Restoring…" : "Review recovery"}
          </button>
          <p className={s.hint}>{failed ? "Resolve missing responses or end the drill with current statuses." :
            "Only cards locked during this drill will be unlocked."}</p>
        </section>
      </div>
      {confirm && <Confirmation recover={confirm === "recover"} count={cards.filter(c => c.status === "locked").length}
        onCancel={() => setConfirm(null)} onConfirm={() => submit(confirm)} />}
    </>
  );
}
