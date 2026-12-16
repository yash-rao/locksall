import { randomUUID } from "node:crypto";
import { blockCard, unblockCard } from "./banks";
import {
  MAX_INCIDENT_CARDS, scenarios,
  type Incident, type IncidentCard, type IncidentCommand,
} from "./incident-types";
import { applyCardStatus, WalletError, type Wallet } from "./store";

function validId(id: unknown): id is string {
  return typeof id === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(id);
}

export function parseCommand(body: Record<string, unknown>): IncidentCommand {
  const { action, id, revision } = body;
  if (action === "start") {
    const { requestId, cardIds, scenario } = body;
    if (!validId(requestId) || typeof scenario !== "string" || !Object.hasOwn(scenarios, scenario)) {
      throw new WalletError("Choose a drill and try again.");
    }
    if (!Array.isArray(cardIds) || !cardIds.length || cardIds.length > MAX_INCIDENT_CARDS ||
        !cardIds.every(validId) || new Set(cardIds).size !== cardIds.length) {
      throw new WalletError(`Select between 1 and ${MAX_INCIDENT_CARDS} different cards.`);
    }
    return { action, requestId, scenario: scenario as keyof typeof scenarios, cardIds };
  }
  if (!validId(id) || typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 1) {
    throw new WalletError("Missing drill or invalid revision.");
  }
  if (action === "retry" || action === "recover" || action === "close") return { action, id, revision };
  if (action === "check") {
    const { index, checked } = body;
    if (typeof index === "number" && Number.isInteger(index) && index >= 0 && typeof checked === "boolean") {
      return { action, id, revision, index, checked };
    }
  }
  throw new WalletError("Choose a valid drill action.");
}

function record(drill: Incident, message: string, time = Date.now()) {
  const last = drill.trace.at(-1)?.at ?? drill.startedAt;
  drill.trace.push({ at: new Date(Math.max(Date.parse(last), time)).toISOString(), message });
  // Bound snapshot size even if the checklist is toggled repeatedly.
  if (drill.trace.length > 100) drill.trace.splice(1, 1);
}

function finish(drill: Incident, reason: "restored" | "kept") {
  record(drill, reason === "restored"
    ? "Restored every card locked by this drill."
    : "Closed the drill without changing the remaining card statuses.");
  drill.phase = "closed";
  drill.closedAt = drill.trace.at(-1)!.at;
  drill.closedAs = reason;
}

// Only failed requests are retried. A preserved card never enters the unlock set.
async function sendRequests(wallet: Wallet, drill: Incident, targets: IncidentCard[]) {
  const lock = drill.phase === "lock";
  const started = Date.now();
  const simulate = lock ? blockCard : unblockCard;
  const responses = await Promise.all(targets.map(async card => ({
    card,
    result: await simulate({ ...card, status: lock ? "ACTIVE" : "BLOCKED" }),
  })));
  responses.sort((a, b) => a.result.latencyMs - b.result.latencyMs);
  for (const { card, result } of responses) {
    card.status = lock
      ? (result.ok ? "locked" : "lock_failed")
      : (result.ok ? "restored" : "restore_failed");
    card.attempts++;
    card.latencyMs = result.latencyMs;
    const outcome = result.ok ? (lock ? "Locked" : "Unlocked") : "Timed out";
    record(drill, `${outcome} •••• ${card.last4} in ${result.latencyMs} ms.`, started + result.latencyMs);
  }

  const successful = responses.filter(r => r.result.ok).map(r => r.card.id);
  await applyCardStatus(wallet, successful, lock);
  if (!lock && successful.length === targets.length) finish(drill, "restored");
}

async function start(wallet: Wallet, command: Extract<IncidentCommand, { action: "start" }>) {
  const { db, userId, incident } = wallet;
  const { requestId, cardIds, scenario } = command;
  // A delayed duplicate must never begin another drill, even after closure.
  const duplicate = await db.auditEvent.findFirst({
    where: { userId, type: "DRILL_STARTED", meta: { path: ["requestId"], equals: requestId } },
    select: { id: true },
  });
  if (duplicate) return;
  if (incident && incident.phase !== "closed") {
    throw new WalletError("Resume or close the active drill first.", 409);
  }
  const cards = await db.card.findMany({
    where: { userId, id: { in: cardIds } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  if (cards.length !== cardIds.length) throw new WalletError("Refresh and select available cards.", 409);
  if (!cards.some(card => card.status === "ACTIVE")) {
    throw new WalletError("Select at least one active card.");
  }

  const drill: Incident = {
    id: randomUUID(),
    revision: 1,
    scenario,
    phase: "lock",
    startedAt: new Date().toISOString(),
    closedAt: null,
    closedAs: null,
    checklist: scenarios[scenario].steps.map(() => false),
    cards: cards.map(({ id, label, provider, last4, status }) => ({
      id, label: label.slice(0, 80), provider: provider.slice(0, 80), last4,
      attempts: 0, latencyMs: 0, status: status === "BLOCKED" ? "preserved" : "lock_failed",
    })),
    trace: [],
  };
  const title = scenarios[scenario].title;
  record(drill, `${title} drill started with ${cards.length} selected.`);
  for (const card of drill.cards) {
    if (card.status === "preserved") record(drill, `Kept •••• ${card.last4} locked.`);
  }
  await sendRequests(wallet, drill, drill.cards.filter(card => card.status !== "preserved"));
  await save(wallet, drill, `${title} drill started.`, requestId);
}

async function save(wallet: Wallet, drill: Incident, message: string, requestId?: string) {
  // A transaction can start before it acquires the user lock. Explicit ordering
  // prevents a later revision from sorting behind a concurrent request.
  const createdAt = new Date(Math.max(Date.now(), wallet.incidentTime + 1));
  const closed = drill.phase === "closed";
  await wallet.db.auditEvent.create({
    data: {
      userId: wallet.userId,
      source: "WEB",
      type: requestId ? "DRILL_STARTED" : closed ? "DRILL_CLOSED" : "DRILL_UPDATED",
      createdAt,
      message: closed ? drill.trace.at(-1)!.message : message,
      meta: requestId ? { incident: drill, requestId } : { incident: drill },
    },
  });
  wallet.incident = drill;
}

export async function runIncident(wallet: Wallet, command: IncidentCommand) {
  if (command.action === "start") return start(wallet, command);
  const drill = wallet.incident;
  if (!drill || drill.id !== command.id || drill.phase === "closed" || drill.revision !== command.revision) {
    throw new WalletError("The drill changed. Refresh to continue.", 409);
  }

  let message: string;
  switch (command.action) {
    case "check": {
      const step = scenarios[drill.scenario].steps[command.index];
      if (!step || drill.phase !== "lock") throw new WalletError("Choose a current checklist step.");
      if (drill.checklist[command.index] === command.checked) return;
      drill.checklist[command.index] = command.checked;
      message = `${command.checked ? "Checked" : "Reopened"} step ${command.index + 1}. ${step}`;
      record(drill, message);
      break;
    }
    case "retry": {
      const failedStatus = drill.phase === "lock" ? "lock_failed" : "restore_failed";
      const retry = drill.cards.filter(card => card.status === failedStatus);
      if (!retry.length) throw new WalletError("There are no failed requests to retry.");
      message = `Retried ${retry.length} timed-out ${retry.length === 1 ? "request" : "requests"}.`;
      record(drill, message);
      await sendRequests(wallet, drill, retry);
      break;
    }
    case "recover": {
      if (drill.phase !== "lock" || !drill.checklist.every(Boolean) ||
          drill.cards.some(card => card.status === "lock_failed")) {
        throw new WalletError("Finish every lock request and checklist step before recovery.");
      }
      const locked = drill.cards.filter(card => card.status === "locked");
      drill.phase = "recover";
      message = "Confirmed recovery and requested unlocks for this drill.";
      record(drill, message);
      await sendRequests(wallet, drill, locked);
      break;
    }
    case "close":
      finish(drill, "kept");
      message = "Closed the drill.";
      break;
  }
  drill.revision++;
  await save(wallet, drill, message);
}
