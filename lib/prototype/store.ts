import type { CardStatus as PrismaCardStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import type { Incident } from "./incident-types";

export type CardStatus = PrismaCardStatus;

export type Card = {
  id: string;
  label: string;
  last4: string;
  provider: string;
  type?: string | null;
  status: CardStatus;
};

export type AuditEvent = {
  id: string;
  ts: string;
  type: string;
  source: "WEB";
  message: string;
  meta?: Prisma.JsonValue;
};

const defaultCards = [
  { label: "Amex Gold", last4: "4455", provider: "AMEX_MOCK", type: "Amex" },
  { label: "Bank of America Debit", last4: "7788", provider: "BOFA_MOCK", type: "Visa" },
  { label: "Capital One Quicksilver", last4: "9911", provider: "CAPONE_MOCK", type: "Mastercard" },
] as const;

export class WalletError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export type Wallet = {
  userId: string;
  db: Prisma.TransactionClient;
  incident: Incident | null;
  incidentTime: number;
};

// Only the incident service writes these event types. The most recent snapshot
// survives pagination of the activity list, including long-running drills.
const incidentTypes = ["DRILL_STARTED", "DRILL_UPDATED", "DRILL_CLOSED"];
const newestFirst = [{ createdAt: "desc" }, { id: "desc" }] as const;

export function withWallet<T>(userId: string, operation: (wallet: Wallet) => Promise<T>) {
  return prisma.$transaction(async (db) => {
    // Coordinate bulk, single-card and drill commands across Vercel instances.
    // READ COMMITTED after this lock sees the preceding request's full commit.
    const users = await db.$queryRaw<{ id: string }[]>`
      SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE
    `;
    if (!users.length) throw new WalletError("Sign in again to continue.", 401);

    const latest = await db.auditEvent.findFirst({
      where: { userId, type: { in: incidentTypes } },
      orderBy: [...newestFirst],
      select: { meta: true, createdAt: true },
    });
    const incident = latest ? (latest.meta as { incident: Incident }).incident : null;
    const incidentTime = latest?.createdAt.getTime() ?? 0;
    return operation({ db, userId, incident, incidentTime });
  }, { isolationLevel: "ReadCommitted", timeout: 10000 });
}

export function requireAvailable(wallet: Wallet, cardId?: string) {
  const drill = wallet.incident;
  if (drill && drill.phase !== "closed" && (!cardId || drill.cards.some(card => card.id === cardId))) {
    throw new WalletError("Finish the active drill on your dashboard before changing these cards.", 409);
  }
}

export async function listCards({ db, userId }: Wallet): Promise<Card[]> {
  const findCards = () => db.card.findMany({
    where: { userId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, label: true, last4: true, provider: true, type: true, status: true },
  });
  const cards = await findCards();
  if (cards.length) return cards;

  // A deliberately emptied wallet should stay empty on the next refresh.
  const removed = await db.auditEvent.findFirst({
    where: { userId, type: "CARD_REMOVED" }, select: { id: true },
  });
  if (removed) return [];
  await db.card.createMany({ data: defaultCards.map(card => ({ userId, ...card })) });
  return findCards();
}

export async function getState(wallet: Wallet) {
  const { db, userId, incident } = wallet;
  const cards = await listCards(wallet);
  const audit = await db.auditEvent.findMany({
    where: { userId },
    orderBy: [...newestFirst],
    take: 50,
    select: { id: true, createdAt: true, type: true, message: true },
  });
  const closed = await db.auditEvent.findMany({
    where: { userId, type: "DRILL_CLOSED" },
    orderBy: [...newestFirst],
    take: 5,
    select: { meta: true },
  });

  return {
    cards,
    audit: audit.map(({ createdAt, ...event }) => ({
      ...event,
      ts: createdAt.toISOString(),
      source: "WEB" as const,
    })),
    incident,
    history: closed.map(row => (row.meta as { incident: Incident }).incident),
  };
}

export function addAudit(
  userId: string,
  event: Omit<AuditEvent, "id" | "ts">,
  db: Prisma.TransactionClient = prisma,
) {
  return db.auditEvent.create({
    data: {
      userId,
      type: event.type,
      source: event.source,
      message: event.message,
      meta: event.meta === undefined ? undefined : (event.meta as Prisma.InputJsonValue),
    },
  });
}

export async function applyCardStatus(
  { userId, db }: Wallet,
  ids: string[],
  lock: boolean,
) {
  if (ids.length === 0) return;
  const { count } = await db.card.updateMany({
    where: { userId, id: { in: ids }, status: lock ? "ACTIVE" : "BLOCKED" },
    data: { status: lock ? "BLOCKED" : "ACTIVE" },
  });
  if (count !== ids.length) throw new WalletError("Card status changed. Refresh your dashboard.", 409);
}
