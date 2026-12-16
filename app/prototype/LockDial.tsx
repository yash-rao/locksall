import { LockKeyhole, LockKeyholeOpen, ShieldCheck } from "lucide-react";
import s from "./dashboard.module.css";

// Each arc represents one card. Preserve an exact count for larger accounts.
export default function LockDial({ count, total, choosing, scanning }: {
  count: number;
  total: number;
  choosing: boolean;
  scanning: boolean;
}) {
  const Icon = choosing ? ShieldCheck : count ? LockKeyhole : LockKeyholeOpen;
  const gaps = Math.max(1, Math.min(total, 24));

  return (
    <div className={s.dial} aria-hidden="true" data-scanning={scanning}>
      <svg viewBox="0 0 220 220" fill="none">
        <defs>
          <linearGradient id="arc" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#62eaff" />
            <stop offset=".6" stopColor="#9dffe8" />
            <stop offset="1" stopColor="#f8ffff" />
          </linearGradient>
          <mask id="segments">
            <circle cx="110" cy="110" r="80" stroke="white" strokeWidth="12" pathLength="100"
              strokeDasharray={gaps > 1 ? `${100 / gaps - 1} 1` : "none"} />
          </mask>
        </defs>
        <circle cx="110" cy="110" r="104" stroke="#d7eeff" strokeOpacity=".58" strokeWidth="6" strokeDasharray="1 7.17" />
        <circle cx="110" cy="110" r="95" stroke="#c1d7fd" strokeOpacity=".35" />
        <g className={s.orbit}>
          <circle cx="110" cy="110" r="95" stroke="url(#arc)" strokeWidth="2" strokeDasharray="40 258.45"/>
          <circle cx="196.7" cy="148.8" r="3.4" fill="#d0fff9" />
          <circle cx="23.3" cy="71.2" r="3.4" fill="#d0fff9" />
        </g>
        <g mask="url(#segments)" transform="rotate(-90 110 110)" strokeWidth="9">
          <circle cx="110" cy="110" r="80" stroke="white" strokeOpacity=".19" />
          <circle className={s.arc} cx="110" cy="110" r="80" stroke="url(#arc)" pathLength="100"
            strokeDasharray="100" strokeDashoffset={100 - (total ? 100 * count / total : 0)} />
        </g>
        <circle cx="110" cy="110" r="66" fill="#0f3571" fillOpacity=".2" stroke="#ffffff38" />
      </svg>
      <div key={`${choosing}-${count}-${scanning}`} className={s.readout}>
        <Icon size={24} />
        <strong>{count}<small> / {total}</small></strong>
        <span>{choosing ? "Selected" : "Locked"}</span>
      </div>
    </div>
  );
}
