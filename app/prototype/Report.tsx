"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Circle, Download, Pause, Play, ShieldCheck, X } from "lucide-react";
import { scenarios, type Incident, type IncidentCard } from "@/lib/prototype/incident-types";
import Frost from "./Frost";
import frost from "./frost.module.css";
import s from "./report.module.css";

const outcomes = {
  locked: "Left locked",
  preserved: "Already locked",
  lock_failed: "Lock failed",
  restore_failed: "Unlock failed",
  restored: "Unlocked",
};

function elapsed(start: string, end: string) {
  const ms = Math.max(0, Date.parse(end) - Date.parse(start));
  const minutes = Math.floor(ms / 60000);
  return (minutes ? `${minutes}m ` : "") + ((ms % 60000) / 1000).toFixed(3) + "s";
}

function masked(card: IncidentCard) {
  return "•••• " + (/^\d{4}$/.test(card.last4) ? card.last4 : "••••");
}

function timing({ attempts, latencyMs }: IncidentCard) {
  if (!attempts) return "No request";
  if (attempts === 1) return `1 attempt · ${latencyMs} ms`;
  return `${attempts} attempts · latest ${latencyMs} ms`;
}

// Only export masked digits, measured results and server-generated timeline text.
function reportText(drill: Incident) {
  const { title, steps } = scenarios[drill.scenario];
  return [
    `LocksAll — ${title} drill`,
    "Simulation only. No real cards or bank accounts were affected.",
    `Started ${drill.startedAt}`,
    `Ended ${drill.closedAt}`,
    "", "Card outcomes",
    ...drill.cards.map(c => `${masked(c)} · ${outcomes[c.status]} · ${timing(c)}`),
    "", "Recovery checklist",
    ...steps.map((step, i) => `[${drill.checklist[i] ? "x" : " "}] ${step}`),
    "", "Timeline (UTC)",
    ...drill.trace.map(event => `${event.at}  ${event.message}`),
  ].join("\n");
}

function Replay({ drill }: { drill: Incident }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const last = drill.trace.length - 1;
  const current = drill.trace[index];

  useEffect(() => {
    if (!playing || index >= last) return;
    const timer = setTimeout(() => {
      setIndex(index + 1);
      if (index + 1 === last) setPlaying(false);
    }, 1600);
    return () => clearTimeout(timer);
  }, [index, last, playing]);

  if (!current) return null;

  return (
    <section className={s.replay} data-playing={playing} aria-label="Incident replay">
      <div className={s.reading}>
        <span>Event {index + 1} of {last + 1}</span>
        <time dateTime={current.at}>+{elapsed(drill.startedAt, current.at)}</time>
      </div>
      <p key={index}>{current.message}</p>
      {last > 0 && (
        <div className={s.transport}>
          <button
            onClick={() => {
              if (index === last) setIndex(0);
              setPlaying(!playing);
            }}
          >
            {playing ? <Pause size={14} /> : <Play size={14} />}
            {playing ? "Pause" : index > 0 && index < last ? "Resume" : "Replay"}
          </button>
          <input
            type="range" aria-label="Timeline event" min="0" max={last} value={index}
            aria-valuetext={`Event ${index + 1} of ${last + 1}. ${current.message}`}
            onChange={event => {
              setPlaying(false);
              setIndex(event.currentTarget.valueAsNumber);
            }}
          />
        </div>
      )}
    </section>
  );
}

export default function Report({ incident, onClose }: { incident: Incident; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { title, steps } = scenarios[incident.scenario];

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref} className={s.dialog} aria-labelledby="report-title"
      onCancel={event => { event.preventDefault(); onClose(); }}
    >
      <header className={s.header}>
        <div>
          <p><ShieldCheck size={16} /> Simulation report</p>
          <h2 id="report-title">{title}</h2>
          <time dateTime={incident.startedAt}>{new Date(incident.startedAt).toLocaleString()}</time>
          {incident.closedAt && <span> · {elapsed(incident.startedAt, incident.closedAt)}</span>}
        </div>
        <button onClick={onClose} aria-label="Close report"><X size={21} /></button>
      </header>
      <div className={s.scroll} tabIndex={0} role="region" aria-label="Report details">
        <Replay key={incident.id} drill={incident} />
        <h3>Card outcomes</h3>
        {incident.cards.map(card => (
          <div key={card.id} className={`${s.card} ${frost.surface}`}>
            <Frost id={card.id} locked={card.status === "locked" || card.status === "preserved"} />
            <strong>{masked(card)}</strong>
            <span>{timing(card)}</span>
            <b className={card.status.endsWith("_failed") ? s.failed : undefined}>
              {outcomes[card.status]}
            </b>
          </div>
        ))}
        <h3>Recovery checklist</h3>
        {steps.map((step, i) => (
          <p className={s.step} key={step}>
            {incident.checklist[i] ? (
              <CheckCircle2 className={s.done} aria-label="Completed" role="img" size={17} />
            ) : (
              <Circle aria-label="Incomplete" role="img" size={17} />
            )}
            {step}
          </p>
        ))}
        <details>
          <summary>Full timeline ({incident.trace.length})</summary>
          {incident.trace.map((event, i) => (
            <p className={s.event} key={i}>
              <time dateTime={event.at}>+{elapsed(incident.startedAt, event.at)}</time>
              {event.message}
            </p>
          ))}
        </details>
      </div>
      <footer className={s.footer}>
        <span>No real cards were affected.</span>
        <a
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(reportText(incident))}`}
          download={`locksall-${incident.scenario}-${incident.startedAt.slice(0, 10)}.txt`}
        >
          <Download size={17} /> Download report
        </a>
      </footer>
    </dialog>
  );
}
