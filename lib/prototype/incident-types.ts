export const MAX_INCIDENT_CARDS = 12;

export const scenarios = {
  wallet: {
    title: "Lost wallet",
    steps: [
      "Check which cards were in the wallet.",
      "Review recent purchases for unfamiliar charges.",
      "Confirm the wallet is back in your possession.",
    ],
  },
  phone: {
    title: "Stolen phone",
    steps: [
      "Mark the missing phone as lost.",
      "Review payment apps and revoke the device’s access.",
      "Confirm your accounts are secure on a trusted device.",
    ],
  },
  travel: {
    title: "Travel emergency",
    steps: [
      "Identify the cards that went missing abroad.",
      "Find a backup way to pay for travel and lodging.",
      "Confirm each card is safe to use again.",
    ],
  },
} as const;

export type Scenario = keyof typeof scenarios;

export type IncidentCard = {
  id: string;
  label: string;
  provider: string;
  last4: string;
  status: "locked" | "preserved" | "lock_failed" | "restored" | "restore_failed";
  latencyMs: number;
  attempts: number;
};

export type IncidentEvent = { at: string; message: string };

export type Incident = {
  id: string;
  revision: number;
  scenario: Scenario;
  phase: "lock" | "recover" | "closed";
  startedAt: string;
  closedAt: string | null;
  closedAs: "restored" | "kept" | null;
  checklist: boolean[];
  cards: IncidentCard[];
  trace: IncidentEvent[];
};

type Revision = Pick<Incident, "id" | "revision">;

export type IncidentCommand =
  | { action: "start"; requestId: string; scenario: Scenario; cardIds: string[] }
  | (Revision & { action: "retry" | "recover" | "close" })
  | (Revision & { action: "check"; index: number; checked: boolean });
