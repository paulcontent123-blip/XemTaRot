import type { TarotCard } from "./types";

const SUIT_ICON: Record<string, string> = { wands: "🔥", cups: "💧", swords: "⚔️", pentacles: "🪙" };
const ROMAN = ["0", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX", "XXI"];

/** Ký hiệu hiển thị khi lá bài chưa có ảnh: số La Mã (Ẩn Chính) hoặc biểu tượng bộ (Ẩn Phụ). */
export function cardSymbol(card: Pick<TarotCard, "suit" | "number">) {
  return card.suit ? (SUIT_ICON[card.suit.key] ?? "✦") : (ROMAN[card.number] ?? "✦");
}
