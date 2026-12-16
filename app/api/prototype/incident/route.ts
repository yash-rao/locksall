import { NextResponse } from "next/server";
import { parseCommand, runIncident } from "@/lib/prototype/incidents";
import { walletRequest } from "@/lib/prototype/requests";
import { getState } from "@/lib/prototype/store";

export function POST(request: Request) {
  return walletRequest(request, async (wallet, body) => {
    await runIncident(wallet, parseCommand(body));
    return NextResponse.json({ ok: true, state: await getState(wallet) });
  });
}
