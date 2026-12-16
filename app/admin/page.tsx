"use client";

import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import AccountShell, { MaskedCard } from "../account/AccountShell";
import styles from "../account/account.module.css";

type AdminUser = {
  id: string;
  name: string | null;
  email: string;
  phone: string | null;
  address: string | null;
  role: "USER" | "ADMIN";
  createdAt: string;
  cards: Array<{ id: string; label: string; provider: string; type: string | null; last4: string; status: string }>;
  _count: { cards: number; auditEvents: number };
};

type Lead = { id: string; email: string; createdAt: string };
type Audit = { id: string; type: string; message: string; createdAt: string; user: { email: string; name: string | null } };

export default function AdminPage() {
  const router = useRouter();
  const { status } = useSession();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [auditEvents, setAuditEvents] = useState<Audit[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState("Users");

  useEffect(() => {
    const controller = new AbortController();
    async function loadAdmin() {
      try {
        const res = await fetch("/api/admin/overview", { signal: controller.signal });
        if (res.status === 401) {
          router.replace("/login?callbackUrl=/admin");
          return;
        }

        const data = await res.json();
        if (controller.signal.aborted) return;
        if (!res.ok) {
          setError(data?.message || "Admin access required.");
          return;
        }

        setUsers(data.users || []);
        setLeads(data.leads || []);
        setAuditEvents(data.auditEvents || []);
      } catch {
        if (!controller.signal.aborted) setError("Unable to load admin data. Please refresh the page.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    if (status === "unauthenticated") router.replace("/login?callbackUrl=/admin");
    if (status === "authenticated") loadAdmin();
    return () => controller.abort();
  }, [status, router]);

  const cards = users.flatMap((user) => user.cards.map((card) => ({ ...card, email: user.email })));
  const counts: Record<string, number> = {
    Users: users.length,
    "Early access": leads.length,
    Cards: cards.length,
    "Audit log": auditEvents.length,
  };

  return (
    <AccountShell
      title="Admin overview"
      subtitle="Review up to 100 recent accounts, early access requests and events per category."
      adminView
      loading={status !== "authenticated" || loading}
    >
      {error ? (
        <p role="alert" className={styles.error}>{error}</p>
      ) : (
        <section className={styles.panel} aria-label="Admin records">
          <div className={styles.filters} role="group" aria-label="View records">
            {Object.entries(counts).map(([name, count]) => (
              <button key={name} aria-pressed={view === name} onClick={() => setView(name)}>
                {name} <span>{count}</span>
              </button>
            ))}
          </div>
          {counts[view] === 0 && <p className={styles.empty}>No records yet.</p>}

          {view === "Users" && users.map((user) => (
            <article className={styles.record} key={user.id}>
              <div className={styles.identity}>
                <span className={styles.avatar} aria-hidden="true">{(user.name || user.email)[0]}</span>
                <div className={styles.details}>
                  <strong>{user.name || "Unnamed user"}</strong>
                  <p>{user.email}</p>
                </div>
              </div>
              <div className={styles.details}>
                <strong>{user.role === "ADMIN" ? "Admin" : "User"}</strong>
                <p>{user._count.cards} {user._count.cards === 1 ? "card" : "cards"} · {user._count.auditEvents} {user._count.auditEvents === 1 ? "event" : "events"}</p>
              </div>
              <div className={styles.details}>
                <p>{user.phone || "No phone"}</p>
                <p>{user.address || "No address"}</p>
              </div>
            </article>
          ))}

          {view === "Early access" && leads.map((lead) => (
            <article className={styles.record} key={lead.id}>
              <strong>{lead.email}</strong>
              <time dateTime={lead.createdAt}>{new Date(lead.createdAt).toLocaleString()}</time>
            </article>
          ))}

          {view === "Cards" && cards.map((card) => (
            <article className={styles.cardRow} key={card.id}>
              <MaskedCard {...card} />
              <p>{card.email}</p>
            </article>
          ))}

          {view === "Audit log" && auditEvents.map((event) => (
            <article className={styles.record} key={event.id}>
              <div className={styles.details}>
                <strong>{event.type}</strong>
                <p>{event.user.email}</p>
              </div>
              <p>{event.message}</p>
              <time dateTime={event.createdAt}>{new Date(event.createdAt).toLocaleString()}</time>
            </article>
          ))}
        </section>
      )}
    </AccountShell>
  );
}
