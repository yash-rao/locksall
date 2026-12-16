import { useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, LockKeyhole, Nfc } from "lucide-react";
import type { Card } from "@/lib/prototype/store";
import { MaskedCard } from "../account/AccountShell";
import Frost from "./Frost";
import frost from "./frost.module.css";
import s from "./deck.module.css";

type Props = { cards: Card[]; busy: boolean; onPractice: (id: string) => void };

// The parent shows an empty state when the wallet has no cards.
export default function CardDeck({ cards, busy, onPractice }: Props) {
  const [selected, select] = useState(cards[0].id);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const index = Math.max(0, cards.findIndex(card => card.id === selected));
  const card = cards[index];
  const move = (by: number) => select(cards[(index + cards.length + by) % cards.length].id);
  const locked = card.status === "BLOCKED";

  return (
    <div>
      <div className={s.browser} role="group" aria-label="Browse cards" onKeyDown={event => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          move(event.key === "ArrowLeft" ? -1 : 1);
        }
      }}>
        <button aria-label="Previous card" disabled={cards.length === 1} onClick={() => move(-1)}><ChevronLeft /></button>
        <div className={s.stack} data-multiple={cards.length > 1} aria-live="polite" aria-atomic="true"
          onTouchStart={({ touches }) => {
            touch.current = touches.length === 1 ? { x: touches[0].clientX, y: touches[0].clientY } : null;
          }}
          onTouchEnd={({ changedTouches }) => {
            if (!touch.current) return;
            const dx = changedTouches[0].clientX - touch.current.x;
            const dy = changedTouches[0].clientY - touch.current.y;
            touch.current = null;
            if (Math.abs(dx) > Math.max(36, Math.abs(dy) * 1.5)) move(dx < 0 ? 1 : -1);
          }}>
          <div className={s.face} key={card.id} data-color={index % 3}>
            <Frost id={card.id} locked={locked} />
            <div><strong>{card.label}</strong><Nfc size={22} /></div>
            <span className={s.chip} />
            <div>•••• {card.last4}<small>{locked && <LockKeyhole size={13} />}{locked ? "Locked" : "Active"}</small></div>
          </div>
        </div>
        <button aria-label="Next card" disabled={cards.length === 1} onClick={() => move(1)}><ChevronRight /></button>
      </div>
      <div className={s.caption}>
        <span>{index + 1} of {cards.length} · {card.provider.replace(/_MOCK$/, "")}</span>
        {locked ? <span>Already locked</span> :
          <button disabled={busy} onClick={() => onPractice(card.id)}>Practice with this card <ArrowRight size={16} /></button>}
      </div>
      {cards.map(item => (
        <button key={item.id} className={`${s.choice} ${frost.surface}`} aria-pressed={item.id === card.id} onClick={() => select(item.id)}>
          <Frost id={item.id} locked={item.status === "BLOCKED"} />
          <MaskedCard {...item} />
        </button>
      ))}
    </div>
  );
}
