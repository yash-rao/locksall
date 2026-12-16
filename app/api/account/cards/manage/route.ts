import { NextResponse } from "next/server";
import { cardInput, text } from "@/lib/prototype/card-input";
import { walletRequest } from "@/lib/prototype/requests";
import { addAudit, requireAvailable, WalletError } from "@/lib/prototype/store";

function manage(request: Request) {
  return walletRequest(request, async (wallet, body) => {
    const { db, userId } = wallet;
    const id = text(body.id);
    if (!id) throw new WalletError("Missing card id.");
    requireAvailable(wallet, id);

    const where = { id, userId };
    const existing = await db.card.findUnique({ where });
    if (!existing) throw new WalletError("Card not found.", 404);

    if (request.method === "DELETE") {
      await db.card.delete({ where });
      await addAudit(userId, {
        type: "CARD_REMOVED",
        source: "WEB",
        message: `${existing.label} ending ${existing.last4} was removed.`,
        meta: { cardId: id },
      }, db);
      return NextResponse.json({ ok: true });
    }

    const status = body.status;
    if (status !== undefined && status !== "ACTIVE" && status !== "BLOCKED") {
      throw new WalletError("Invalid card status.");
    }
    const edits = ["label", "provider", "type", "last4"].some(field => field in body);
    if (!edits && !status) throw new WalletError("Choose a change to make.");
    const details = edits ? cardInput({ ...existing, ...body }) : {};
    const card = await db.card.update({ where, data: { ...details, status } });

    await addAudit(userId, {
      type: status ? `CARD_${status}` : "CARD_UPDATED",
      source: "WEB",
      message: status
        ? `${card.label} ending ${card.last4} was ${status === "BLOCKED" ? "locked" : "unlocked"}.`
        : `${card.label} ending ${card.last4} was updated.`,
      meta: { cardId: id },
    }, db);
    return NextResponse.json({ ok: true, card });
  });
}

export { manage as PATCH, manage as DELETE };
