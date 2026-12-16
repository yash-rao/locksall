import { useState } from "react";
import { Check, LockKeyhole, LockKeyholeOpen } from "lucide-react";
import s from "./page.module.css";

const sampleCards = [
  ["Everyday", "4829"],
  ["Travel", "7216"],
  ["Business", "3045"],
];

const steps = [
  ["Review your cards", "Check the last four digits and status of each sample card."],
  ["Lock them together", "Select Lock all cards and watch all three statuses change."],
  ["Unlock when ready", "Found your wallet? Restore access with the same button."],
];

export default function Demo() {
  const [locked, setLocked] = useState(false);
  const [used, setUsed] = useState(false);

  return (
    <section id="how-it-works" className={s.demo}>
      <div className={`${s.wrap} ${s.section} ${s.split}`}>
        <div>
          <p className={s.eyebrow}>How it works</p>
          <h2 className={s.heading}>Try it for yourself.</h2>
          <ol className={s.steps}>
            {steps.map(([title, text], index) => (
              <li key={title}>
                <span>{index + 1}</span>
                <div><h3>{title}</h3><p>{text}</p></div>
              </li>
            ))}
          </ol>
        </div>
        <div className={s.wallet} id="demo">
          <div className={s.walletHeading}><h3>My cards</h3><span>Interactive demo</span></div>
          {sampleCards.map(([name, digits]) => (
            <div className={s.row} key={name}>
              <div className={s.miniCard} />
              <div><strong>{name}</strong><p>•••• {digits}</p></div>
              <span className={locked ? s.locked : s.active}>
                {locked ? <LockKeyhole size={13} /> : <Check size={14} />}
                {locked ? "Locked" : "Active"}
              </span>
            </div>
          ))}
          <button className={s.button} onClick={() => { setLocked(!locked); setUsed(true); }}>
            {locked ? <><LockKeyholeOpen size={18} />Unlock all cards</> : <><LockKeyhole size={18} />Lock all cards</>}
          </button>
          <p role="status">{used ? `All three sample cards are ${locked ? "locked" : "active"}.` : "Sample cards only. No real bank is connected."}</p>
        </div>
      </div>
    </section>
  );
}
