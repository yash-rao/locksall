import { NextResponse } from "next/server";
import { blockCard, unblockCard } from "./banks";
import { walletRequest } from "./requests";
import { applyCardStatus, listCards, requireAvailable } from "./store";

export function bulkCommand(request: Request, lock: boolean) {
  return walletRequest(request, async wallet => {
    requireAvailable(wallet);
    const { userId, db } = wallet;
    const cards = (await listCards(wallet)).filter(card => card.status === (lock ? "ACTIVE" : "BLOCKED"));
    const started = Date.now();
    const results = await Promise.all(cards.map(lock ? blockCard : unblockCard));
    await applyCardStatus(wallet, results.filter(r => r.ok).map(r => r.cardId), lock);

    const action = lock ? "lock" : "unlock";
    const finished = Date.now();
    await db.auditEvent.createMany({
      data: [
        {
          userId, source: "WEB", type: lock ? "BLOCK_ALL_REQUESTED" : "UNBLOCK_ALL_REQUESTED",
          message: `Requested to ${action} all cards.`, createdAt: new Date(started),
        },
        ...results.map((result, index) => ({
          userId, source: "WEB",
          type: result.ok ? (lock ? "CARD_BLOCKED" : "CARD_UNBLOCKED") : "REQUEST_FAILED",
          message: result.ok
            ? `${lock ? "Locked" : "Unlocked"} ${result.cardId} (${result.provider})`
            : `No response for card ending ${cards[index].last4}.`,
          meta: result,
          createdAt: new Date(started + result.latencyMs),
        })),
        {
          userId, source: "WEB", type: "REQUEST_COMPLETED", createdAt: new Date(finished),
          message: `Finished the ${action} request in ${finished - started} ms.`,
        },
      ],
    });
    return NextResponse.json({ ok: results.every(r => r.ok), results });
  }, false);
}
