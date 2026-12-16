import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { WalletError, withWallet, type Wallet } from "./store";

function checkOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  const url = new URL(request.url);
  // Next may use a loopback origin internally behind a reverse proxy.
  const host = request.headers.get("host");
  const protocol = request.headers.get("x-forwarded-proto") || url.protocol.slice(0, -1);
  if ((site && site !== "same-origin") ||
      (origin && origin !== url.origin && origin !== `${protocol}://${host}`)) {
    throw new WalletError("Use the LocksAll app to make this change.", 403);
  }
}

type Operation = (wallet: Wallet, body: Record<string, unknown>) => Promise<NextResponse>;

export async function walletRequest(request: Request, operation: Operation, json = true) {
  try {
    if (request.method !== "GET") checkOrigin(request);
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) throw new WalletError("Sign in again to continue.", 401);

    let body = {};
    if (json) {
      const type = request.headers.get("content-type")?.split(";")[0].trim();
      if (type !== "application/json") throw new WalletError("Expected a JSON request.", 415);
      if (Number(request.headers.get("content-length")) > 16384) {
        throw new WalletError("The request is too large.", 413);
      }
      const input = await request.json().catch(() => null);
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        throw new WalletError("Enter valid details.");
      }
      body = input;
    }
    const response = await withWallet(session.user.id, wallet => operation(wallet, body));
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    const known = error instanceof WalletError;
    return NextResponse.json({
      ok: false,
      message: known ? error.message : "Couldn’t confirm the wallet status. Refresh and try again.",
    }, { status: known ? error.status : 503 });
  }
}
