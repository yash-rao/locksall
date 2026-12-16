"use client";

import Image from "next/image";
import { LockKeyhole, LockKeyholeOpen, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { mountVault } from "./scene";
import s from "./vault.module.css";

export default function Vault() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const controller = useRef<ReturnType<typeof mountVault> | null>(null);
  const [ready, setReady] = useState(false);
  const [locked, setLocked] = useState(true);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const element = canvas.current;
    if (!element || !window.WebGL2RenderingContext) return;
    let disposed = false;
    const fallback = () => setReady(false);
    const resume = () => setReady(true);
    element.addEventListener("webglcontextlost", fallback);
    element.addEventListener("webglcontextrestored", resume);
    import("./scene").then(({ mountVault }) => {
      if (!disposed) controller.current = mountVault(element, resume);
    }).catch(fallback);
    return () => {
      disposed = true;
      element.removeEventListener("webglcontextlost", fallback);
      element.removeEventListener("webglcontextrestored", resume);
      controller.current?.dispose();
      controller.current = null;
    };
  }, []);

  useEffect(() => {
    controller.current?.update(locked, paused);
  }, [locked, paused, ready]);

  return (
    <div className={s.stage} data-ready={ready} data-locked={locked} data-paused={paused}>
      <div className={s.sky} aria-hidden>
        <div className={s.orbit}><i /><i /><i /></div>
        <div className={s.orbit}><i /></div>
        <div className={s.orbit}><i /><i /></div>
        <div key={String(locked)} className={s.pulse} />
      </div>
      <div className={s.shadow} aria-hidden />
      <div className={s.poster} aria-hidden>
        {locked ? <Image src="/locksall-cards.webp" alt="" width={1402} height={1122} unoptimized preload /> :
          <div className={s.fan}><i /><i /><i>LocksAll</i></div>}
      </div>
      <canvas className={s.render} ref={canvas} aria-hidden />
      <button
        className={s.toggle} role="switch" aria-label="Lock three sample cards" aria-checked={locked}
        onClick={() => setLocked(!locked)}
      >
        <span className={s.symbol} key={String(locked)}>{locked ? <LockKeyhole /> : <LockKeyholeOpen />}</span>
        <span>{locked ? "3 demo cards locked" : "3 demo cards active"}</span>
        <span className={s.switch} />
      </button>
      <button className={s.pause} aria-label={paused ? "Play 3D animation" : "Pause 3D animation"}
        onClick={() => setPaused(!paused)}>
        {paused ? <Play size={15} /> : <Pause size={15} />}
      </button>
    </div>
  );
}
