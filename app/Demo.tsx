"use client";

import { type CSSProperties, useEffect, useState } from "react";
import {
  Activity, Check, ChevronDown, CircleAlert, LockKeyhole, LockKeyholeOpen,
  Pause, Play, RotateCcw, SkipForward,
} from "lucide-react";
import s from "./Demo.module.css";

const cards = [
  { name: "Everyday", digits: "4829", delay: 480, path: "M 55 114 C 125 114 107 34 200 34" },
  { name: "Travel", digits: "7216", delay: 920, path: "M 55 114 H 200" },
  { name: "Business", digits: "3045", delay: 1500, path: "M 55 114 C 125 114 107 194 200 194" },
];

const timeoutAt = 1800;
const retryDelay = 660;

type Request = { locking: boolean; timeout: boolean; retried: boolean };

function cardState(index: number, request: Request | null, time: number) {
  const delayed = request?.timeout && index === cards.length - 1;
  const retrying = delayed && request.retried && time >= timeoutAt;
  const failed = delayed && time >= timeoutAt && !retrying;
  const duration = retrying ? retryDelay : delayed ? timeoutAt : cards[index].delay;
  const elapsed = retrying ? time - timeoutAt : time;
  const pending = request && elapsed < duration;
  const confirmed = request && !pending && !failed;
  const locked = request && (confirmed ? request.locking : !request.locking);
  const label = failed ? "No reply" : pending ? retrying ? "Retrying" : "Waiting" : locked ? "Locked" : "Active";
  return { failed, confirmed, pending, locked, label, duration, progress: Math.min(1, elapsed / duration) };
}

function seconds(time: number) {
  return (time / 1000).toFixed(2) + " s";
}

export default function Demo() {
  const [request, setRequest] = useState<Request | null>(null);
  const [simulateTimeout, setSimulateTimeout] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [time, setTime] = useState(0);
  const [running, setPlaying] = useState(false);
  const duration = request?.timeout ? timeoutAt + (request.retried ? retryDelay : 0) : cards[2].delay;
  const finished = request && time >= duration;
  const playing = running && !finished;
  const paused = request && !finished && !playing;
  const retry = finished && request.timeout && !request.retried;
  const locking = !request?.locking;
  const states = cards.map((_, i) => cardState(i, request, time));
  const total = states.filter(state => state.confirmed).length;
  const hubLocked = total === cards.length ? request?.locking : request && !request.locking;
  const HubIcon = hubLocked ? LockKeyhole : LockKeyholeOpen;

  // The whole diagram derives from one clock so scrubbing and replay use the
  // same response order. There are no outstanding per-card timers to cancel.
  useEffect(() => {
    if (!playing) return;
    let frame: number;
    let last = performance.now();
    function advance(now: number) {
      const delta = Math.max(0, now - last) * speed;
      last = now;
      setTime(previous => Math.min(previous + delta, duration));
      frame = requestAnimationFrame(advance);
    }
    frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, duration]);


  function run() {
    if (paused) {
      setTime(duration);
      return;
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (request && retry) {
      setRequest({ ...request, retried: true });
      setTime(reduce ? timeoutAt + retryDelay : timeoutAt);
    } else {
      setRequest({ locking, timeout: simulateTimeout, retried: false });
      setTime(reduce ? simulateTimeout ? timeoutAt : cards[2].delay : 0);
      setSimulateTimeout(false);
    }
    setPlaying(!reduce);
  }

  function togglePlayback() {
    if (finished) setTime(0);
    setPlaying(!playing);
  }

  const status = !request ? "Sample cards only. No bank is connected."
    : paused ? "Playback paused. Press play or jump to the result."
    : !finished ? "Waiting for simulated bank responses…"
    : retry ? "Business didn’t respond. Retry just that card."
    : request.locking ? "All three sample cards are locked." : "All three sample cards are active.";
  const ActionIcon = paused ? SkipForward : retry ? RotateCcw : locking ? LockKeyhole : LockKeyholeOpen;
  const action = paused ? "Jump to result" : retry ? "Retry Business" : locking ? "Lock all cards" : "Unlock all cards";
  const playback = playing ? "Pause" : paused ? "Play" : "Replay";
  const PlaybackIcon = playing ? Pause : paused ? Play : RotateCcw;

  return (
    <section id="how-it-works" className={s.demo} aria-labelledby="demo-title">
      <div className={s.layout}>
        <div className={s.intro}>
          <p className={s.eyebrow}>Interactive demo</p>
          <h2 id="demo-title">One tap. <br />Three cards.</h2>
          <p>Watch each simulated bank respond, then drag the timeline to see exactly when each card changed.</p>
        </div>

        <div id="demo" className={s.console}>
          <div className={s.title}>
            <h3><Activity size={20} aria-hidden /> Response timeline</h3>
            <span>{seconds(time)}</span>
          </div>
          <div className={s.field}>
            <div className={s.map} aria-hidden>
              <svg viewBox="0 0 200 228" preserveAspectRatio="none" fill="none">
                {cards.map(({ path }, index) => {
                  const { confirmed, failed, pending, progress } = states[index];
                  return (
                    <g key={path} strokeLinecap="round">
                      <path d={path} stroke="#8eb2ff" strokeOpacity=".48" strokeWidth="1.6" strokeDasharray="3 6" />
                      {request && (
                        <path d={path} pathLength="1" stroke={failed ? "#ffb955" : "#6dafff"}
                          strokeWidth="2.5" strokeDasharray={`${progress} 2`} opacity={confirmed ? 1 : .85} />
                      )}
                      {pending && (
                        <path className={s.signal} d={path} stroke="#ecffff" strokeWidth="7" pathLength="1"
                          strokeDasharray=".003 2" strokeDashoffset={-progress} />
                      )}
                    </g>
                  );
                })}
              </svg>
              <div className={s.hub} data-pulse={playing}>
                <HubIcon key={String(hubLocked)} strokeWidth={1.9} />
              </div>
            </div>
            <ul className={s.cards}>
              {cards.map(({ name, digits }, index) => {
                const { failed, pending, locked, label, duration } = states[index];
                const Icon = failed ? CircleAlert : pending ? Activity : locked ? LockKeyhole : Check;
                return (
                  <li key={name} data-status={label}>
                    <span className={s.card} aria-hidden />
                    <div className={s.name}><strong>{name}</strong><span>•••• {digits}</span></div>
                    <div className={s.reply}>
                      <span key={label}><Icon size={14} aria-hidden />{label}</span>
                      {request && <small>{pending ? "—" : seconds(duration)}</small>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className={s.player}>
            <button disabled={!request} onClick={togglePlayback} aria-label={playback + " simulation"}>
              <PlaybackIcon size={17} aria-hidden /> {playback}
            </button>
            <input type="range" aria-label="Simulation timeline" aria-valuetext={seconds(time)}
              style={{ "--elapsed": `${100 * time / duration}%` } as CSSProperties}
              min={0} max={duration} step="10" value={Math.round(time / 10) * 10} disabled={!request}
              onChange={event => { setPlaying(false); setTime(event.currentTarget.valueAsNumber); }} />
            <label className={s.speed}>
              <select value={speed} onChange={event => setSpeed(Number(event.target.value))} aria-label="Playback speed">
                {[0.25, 0.5, 1, 2].map(rate => <option key={rate} value={rate}>{rate}×</option>)}
              </select>
              <ChevronDown size={14} aria-hidden />
            </label>
          </div>
        </div>

        <div className={s.controls}>
          <label className={s.option}>
            <input type="checkbox" checked={simulateTimeout} disabled={!!(paused || playing || retry)}
              onChange={event => setSimulateTimeout(event.target.checked)} />
            Simulate a bank timeout
          </label>
          <button className={s.action} onClick={run} disabled={playing}>
            {playing ? <><Activity size={18} aria-hidden />{total} of 3 confirmed</> : <><ActionIcon size={18} aria-hidden />{action}</>}
          </button>
          <p role="status">{status}</p>
        </div>
      </div>
    </section>
  );
}
