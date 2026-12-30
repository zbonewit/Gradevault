import type { CardRecord } from "../grading/evaluateCard";

const STORAGE_KEY = "gradevault_cards_v1";

export function loadVaultCards(): CardRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CardRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveVaultCards(cards: CardRecord[]): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cards));
}

export function upsertVaultCard(card: CardRecord): CardRecord[] {
  const existing = loadVaultCards();
  const idx = existing.findIndex((c) => c.id === card.id);
  const next =
    idx >= 0
      ? existing.map((c, i) => (i === idx ? card : c))
      : [card, ...existing];
  saveVaultCards(next);
  return next;
}

export function deleteVaultCard(id: string): CardRecord[] {
  const next = loadVaultCards().filter((c) => c.id !== id);
  saveVaultCards(next);
  return next;
}

export function exportVaultJson(cards: CardRecord[]): string {
  return JSON.stringify(cards, null, 2);
}

export function importVaultJson(jsonText: string): CardRecord[] {
  const parsed = JSON.parse(jsonText);
  if (!Array.isArray(parsed)) {
    throw new Error("Vault backup must be a JSON array of cards.");
  }
  const records = parsed as CardRecord[];
  saveVaultCards(records);
  return records;
}
