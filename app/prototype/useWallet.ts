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
  const inFlight = useRef(false);
  const poll = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    poll.current?.abort();
    const controller = new AbortController();
    poll.current = controller;
    const { signal } = controller;
    try {
      const response = await fetch("/api/prototype/state", { signal });
      if (response.status === 401) return router.replace(login);
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (!signal.aborted) {
        setSnapshot(data.state);
        setLoadError(false);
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
      if (!response.ok || !data.ok) {
        setNotice(data.message || "Some simulated banks didn’t respond. Check your cards before trying again.");
        await refresh();
        return;
      }
      if (quick) {
        await refresh();
        return;
      }
      setSnapshot(data.state);
      return data.state;
    } catch {
      setNotice("Couldn’t confirm the request. Review the latest status before trying again.");
      await refresh();
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  return { snapshot, run, pending, notice, loadError, busy: !!pending || loadError };
}
