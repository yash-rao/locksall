import { NextResponse } from "next/server";
import { walletRequest } from "@/lib/prototype/requests";
import { getState } from "@/lib/prototype/store";

export function GET(request: Request) {
  return walletRequest(request, async wallet => {
    return NextResponse.json({ ok: true, state: await getState(wallet) });
  }, false);
}
