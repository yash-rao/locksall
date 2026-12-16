import { WalletError } from "./store";

export function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export function cardInput(body: Record<string, unknown>) {
  const label = text(body.label);
  const provider = text(body.provider);
  const type = text(body.type);
  const last4 = text(body.last4);

  if (!label || !provider || !/^\d{4}$/.test(last4)) {
    throw new WalletError("Add a card name, provider and exactly four digits.");
  }
  if ([label, provider, type].some(value => value.length > 80)) {
    throw new WalletError("Use up to 80 characters per card field.");
  }
  if ([label, provider, type].some(value => /(?:\d[ -]?){12}/.test(value))) {
    throw new WalletError("Use sample names and only the last four digits.");
  }
  return { label, provider, type: type || null, last4 };
}
