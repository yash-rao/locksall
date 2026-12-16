import { NextResponse } from "next/server";
import { cardInput } from "@/lib/prototype/card-input";
import { walletRequest } from "@/lib/prototype/requests";
import { addAudit } from "@/lib/prototype/store";

export function GET(request: Request) {
  return walletRequest(request, async ({ db, userId, incident }) => {
    const cards = await db.card.findMany({
      where: { userId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    const drillCardIds = incident && incident.phase !== "closed" ? incident.cards.map(card => card.id) : [];
    return NextResponse.json({ ok: true, cards, drillCardIds });
  }, false);
}

export function POST(request: Request) {
  return walletRequest(request, async ({ db, userId }, body) => {
    const card = await db.card.create({ data: { userId, ...cardInput(body) } });
    await addAudit(userId, {
      type: "CARD_ADDED",
      source: "WEB",
      message: `${card.label} ending ${card.last4} was added.`,
      meta: { cardId: card.id },
    }, db);
    return NextResponse.json({ ok: true, card }, { status: 201 });
  });
}
