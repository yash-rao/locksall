"use client";

import Security from "./Security";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import AccountShell, { MaskedCard } from "./AccountShell";
import styles from "./account.module.css";

type User = {
  id: string;
  name: string | null;
  email: string;
  phone: string | null;
  address: string | null;
  role: "USER" | "ADMIN";
  isAdmin?: boolean;
};

type Card = {
  id: string;
  label: string;
  provider: string;
  type: string | null;
  last4: string;
  status: "ACTIVE" | "BLOCKED";
};

const emptyCard = { label: "", provider: "", type: "", last4: "" };

export default function AccountPage() {
  const router = useRouter();
  const { status } = useSession();
  const [user, setUser] = useState<User | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [drillCards, setDrillCards] = useState<string[]>([]);
  const [profile, setProfile] = useState({ name: "", phone: "", address: "" });
  const [newCard, setNewCard] = useState(emptyCard);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function loadAccount() {
      try {
        const [accountRes, cardsRes] = await Promise.all([
          fetch("/api/account", { signal }),
          fetch("/api/account/cards", { signal }),
        ]);

        if (accountRes.status === 401 || cardsRes.status === 401) {
          router.replace("/login?callbackUrl=/account");
          return;
        }

        const accountData = await accountRes.json();
        const cardsData = await cardsRes.json();
        if (signal.aborted) return;
        if (!accountRes.ok || !cardsRes.ok) {
          setError(accountData?.message || cardsData?.message || "Unable to load account.");
          return;
        }

        setUser(accountData.user);
        setProfile({
          name: accountData.user.name || "",
          phone: accountData.user.phone || "",
          address: accountData.user.address || "",
        });
        setCards(cardsData.cards || []);
        setDrillCards(cardsData.drillCardIds || []);
      } catch {
        if (!signal.aborted) setError("Unable to load account. Please refresh the page.");
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }

    if (status === "unauthenticated") router.replace("/login?callbackUrl=/account");
    if (status === "authenticated") loadAccount();
    return () => controller.abort();
  }, [status, router]);

  async function save(path: string, method: "POST" | "PATCH" | "DELETE", body: object, success: string) {
    setPending(true);
    setMessage("");
    setError("");
    try {
      const res = await fetch(path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.status === 401) {
        router.replace("/login?callbackUrl=/account");
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message || "Unable to save your changes.");
        return;
      }
      setMessage(success);
      return data;
    } catch {
      setError("Unable to save your changes. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    const data = await save("/api/account", "PATCH", profile, "Profile updated.");
    if (data) setUser(data.user);
  }

  async function addCard(event: React.FormEvent) {
    event.preventDefault();
    const data = await save("/api/account/cards", "POST", newCard, "Card added.");
    if (!data) return;
    setCards((current) => [...current, data.card]);
    setNewCard(emptyCard);
    setAdding(false);
  }

  async function toggleCard(card: Card) {
    const status = card.status === "BLOCKED" ? "ACTIVE" : "BLOCKED";
    const data = await save("/api/account/cards/manage", "PATCH", { id: card.id, status }, "Card updated.");
    if (data) setCards((current) => current.map((item) => item.id === data.card.id ? data.card : item));
  }

  async function removeCard(id: string) {
    const data = await save("/api/account/cards/manage", "DELETE", { id }, "Card removed.");
    if (data) {
      setCards((current) => current.filter((card) => card.id !== id));
      setRemoving(null);
    }
  }

  return (
    <AccountShell
      title="My account"
      subtitle="Manage your profile and test cards. Changes here won’t affect your bank."
      isAdmin={user?.isAdmin}
      loading={status !== "authenticated" || loading}
    >
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {message && <p role="status" className={styles.message}>{message}</p>}

      {user && (
        <div className={styles.grid}>
          <form className={styles.panel} onSubmit={saveProfile}>
            <div className={styles.panelHead}>
              <h2>Personal details</h2>
            </div>
            <div className={styles.identity}>
              <span className={styles.avatar} aria-hidden="true">{(user.name || user.email)[0]}</span>
              <div className={styles.details}>
                <strong>{user.name || "My profile"}</strong>
                <p>{user.email}</p>
              </div>
            </div>
            <label>
              Name
              <input autoComplete="name" value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
            </label>
            <label>
              Phone
              <input type="tel" autoComplete="tel" value={profile.phone}
                onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
            </label>
            <label>
              Address
              <textarea autoComplete="street-address" rows={2} value={profile.address}
                onChange={(e) => setProfile({ ...profile, address: e.target.value })} />
            </label>
            <button className={styles.primary} disabled={pending}>Save profile</button>
          </form>

          <section className={styles.panel}>
            <div className={styles.panelHead}>
              <h2>My cards <span>{cards.length}</span></h2>
              <button
                className={styles.secondary}
                disabled={pending}
                aria-expanded={adding}
                aria-controls="add-card"
                onClick={() => setAdding(!adding)}
              >
                {adding ? "Cancel" : "＋ Add card"}
              </button>
            </div>

            {drillCards.length > 0 && (
              <div className={styles.drillInfo}>
                <strong>Practice drill in progress</strong>
                <p>Finish the drill to make changes to the cards in it.</p>
                <Link href="/prototype">Resume drill →</Link>
              </div>
            )}
            <form id="add-card" className={styles.newCard} onSubmit={addCard} hidden={!adding} autoComplete="off">
              <p>Use sample details and enter only the last four digits.</p>
              <div className={styles.fields}>
                <label>
                  Card name
                  <input required maxLength={80} placeholder="Everyday card" value={newCard.label}
                    onChange={(e) => setNewCard({ ...newCard, label: e.target.value })} />
                </label>
                <label>
                  Provider
                  <input required maxLength={80} placeholder="Chase" value={newCard.provider}
                    onChange={(e) => setNewCard({ ...newCard, provider: e.target.value })} />
                </label>
                <label>
                  Type (optional)
                  <input maxLength={80} placeholder="Visa" value={newCard.type}
                    onChange={(e) => setNewCard({ ...newCard, type: e.target.value })} />
                </label>
                <label>
                  Last four digits
                  <input required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="1234"
                    value={newCard.last4} onChange={(e) => setNewCard({ ...newCard, last4: e.target.value.replace(/\D/g, "").slice(0, 4) })} />
                </label>
              </div>
              <button className={styles.primary} disabled={pending}>Save card</button>
            </form>

            {!cards.length && !adding && <p className={styles.empty}>Add a test card to try locking and unlocking it.</p>}
            {cards.map((card) => (
              <article key={card.id} className={styles.cardRow}>
                <MaskedCard {...card} />
                <div className={styles.cardActions}>
                  {drillCards.includes(card.id) ? (
                    <Link className={styles.secondary} href="/prototype">In drill →</Link>
                  ) : removing === card.id ? (
                    <>
                      <button disabled={pending} onClick={() => setRemoving(null)} className={styles.secondary}>Cancel</button>
                      <button disabled={pending} onClick={() => removeCard(card.id)} className={styles.remove}>Confirm removal</button>
                    </>
                  ) : (
                    <>
                      <button disabled={pending} className={styles.secondary} onClick={() => toggleCard(card)}>
                        {card.status === "BLOCKED" ? "Unlock" : "Lock"}
                      </button>
                      <button
                        disabled={pending}
                        className={styles.remove}
                        aria-label={`Remove ${card.label} ending in ${card.last4}`}
                        title="Remove card"
                        onClick={() => setRemoving(card.id)}
                      >
                        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
                          stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M3 6h18M9 6V3h6v3m3.5 0-.9 13a2 2 0 0 1-2 2H8.4a2 2 0 0 1-2-2L5.5 6M10 10v7m4-7v7" />
                        </svg>
                      </button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </section>
          <Security />
        </div>
      )}
    </AccountShell>
  );
}
