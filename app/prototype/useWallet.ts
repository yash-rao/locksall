import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AuditEvent, Card } from "@/lib/prototype/store";
import type { Incident, IncidentCommand } from "@/lib/prototype/incident-types";

export type Snapshot = {
  cards: Card[];
  audit: AuditEvent[];
  incident: Incident | null;
  history: Incident[];
};

export type Command = IncidentCommand | "block" | "unblock";

export function useWallet(login: string) {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [pending, setPending] = useState<Command | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [notice, setNotice] = useState("");
  const [changes, setChanges] = useState<Set<string>>(new Set());
  const [haptics, setHaptics] = useState(false);
  useEffect(() => {
    if (!changes.size) return;
    const timer = setTimeout(() => setChanges(new Set()), 1250);
    return () => clearTimeout(timer);
  }, [changes]);

  const inFlight = useRef(false);
  const poll = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    poll.current?.abort();
    const controller = new AbortController();
    poll.current = controller;
    const { signal } = controller;
    try {
      const response = await fetch("/api/prototype/state", { signal });
      if (response.status === 401) {
        router.replace(login);
        return;
      }
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!signal.aborted) {
        setSnapshot(data.state);
        setLoadError(false);
        return data.state as Snapshot;
      }
    } catch {
      if (!signal.aborted) setLoadError(true);
    }
  }, [login, router]);

  useEffect(() => {
    function sync() {
      if (!inFlight.current && !document.hidden) void refresh();
    }
    sync();
    const timer = setInterval(sync, 10000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      poll.current?.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [refresh]);

  async function run(command: Command): Promise<Snapshot | undefined> {
    if (inFlight.current || loadError) return;
    // Never let a read issued before the command overwrite its response.
    inFlight.current = true;
    poll.current?.abort();
    setChanges(new Set());
    setPending(command);
    setNotice("");
    try {
      const quick = typeof command === "string";
      const response = quick
        ? await fetch(`/api/prototype/${command}-all`, { method: "POST" })
        : await fetch("/api/prototype/incident", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(command),
        });
      if (response.status === 401) {
        router.replace(login);
        return;
      }
      const data = await response.json();
      // Bulk requests can partially succeed. Confirm both the individual
      // response and the persisted status before showing any feedback.
      if (!response.ok || (!data.ok && !(quick && Array.isArray(data.results)))) {
        setNotice(data.message || "Couldn’t confirm the request. Check your card statuses.");
        await refresh();
        return;
      }
      const confirmed = new Map<string, Card["status"]>();
      let next: Snapshot | undefined;
      if (quick) {
        for (const result of data.results) {
          if (result.ok) confirmed.set(result.cardId, command === "block" ? "BLOCKED" : "ACTIVE");
        }
        if (!data.ok) {
          const missed = snapshot?.cards.filter(c =>
            data.results.some((r: { cardId: string; ok: boolean }) => !r.ok && r.cardId === c.id));
          setNotice("Bank timeout for " + missed?.map(c => "•••• " + c.last4).join(", ") + ". Check the status before retrying.");
        }
        next = await refresh();
      } else {
        next = data.state as Snapshot;
        setSnapshot(next);
        if (["start", "retry", "recover"].includes(command.action)) {
          for (const card of next.incident?.cards ?? []) {
            if (card.status === "locked" || card.status === "restored") confirmed.set(card.id, card.status === "locked" ? "BLOCKED" : "ACTIVE");
          }
        }
      }
      const changed = new Set<string>();
      for (const card of next?.cards ?? []) {
        const previous = snapshot?.cards.find(c => c.id === card.id);
        if (previous && previous.status !== card.status && confirmed.get(card.id) === card.status) changed.add(card.id);
      }
      setChanges(changed);
      if (changed.size && haptics && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        try { navigator.vibrate?.(30); } catch { /* Device feedback is optional. */ }
      }
      return next;
    } catch {
      setNotice("Couldn’t confirm the request. Review the latest status before trying again.");
      await refresh();
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  return { changes, haptics, setHaptics, snapshot, run, pending, notice, loadError, busy: !!pending || loadError };
}
