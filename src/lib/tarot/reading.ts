import type { Pick } from "./draw";
import type { Spread, SpreadPosition, Suit, TarotCard, Topic } from "./types";

export type ReadingCard = {
  position: SpreadPosition;
  card: TarotCard;
  reversed: boolean;
  keywords: string[];
  meaning: string;
};

export type Reading = {
  spread: Spread;
  topicSlug: string;
  cards: ReadingCard[];
  summary: string[];
};

type MeaningLookup = (slug: string, reversed: boolean) => string | undefined;

/** Ghép lá đã rút + vị trí + lời giải. Không có lời giải trong DB thì dựng câu từ từ khóa. */
export function buildReading(
  spread: Spread,
  topic: Topic,
  picks: Pick[],
  cardsBySlug: Map<string, TarotCard>,
  lookupMeaning: MeaningLookup,
): Reading {
  if (picks.length !== spread.positions.length) {
    throw new Error(`Trải bài ${spread.slug} cần ${spread.positions.length} lá, nhận ${picks.length}`);
  }
  const cards = picks.map((pick, i): ReadingCard => {
    const card = cardsBySlug.get(pick.slug);
    if (!card) throw new Error(`Không tìm thấy lá bài: ${pick.slug}`);
    const position = spread.positions[i];
    const keywords = pick.reversed ? card.keywordsReversed : card.keywordsUpright;
    const meaning =
      lookupMeaning(card.slug, pick.reversed) ??
      `Ở vị trí "${position.name}", lá ${card.nameVi}${pick.reversed ? " (ngược)" : ""} nói về ${keywords.join(", ")}.`;
    return { position, card, reversed: pick.reversed, keywords, meaning };
  });

  return { spread, topicSlug: topic.slug, cards, summary: summarize(cards, topic) };
}

/** Thông điệp tổng hợp dựa trên luật đọc bài phổ biến. */
export function summarize(cards: ReadingCard[], topic: Topic): string[] {
  const lines: string[] = [];
  const total = cards.length;

  if (total > 1) {
    const majors = cards.filter((c) => c.card.arcana === "major").length;
    if (majors / total >= 0.5) {
      lines.push(
        `${majors}/${total} lá thuộc Ẩn Chính (Major Arcana) — đây là giai đoạn mang tính bước ngoặt, ảnh hưởng lâu dài tới bạn.`,
      );
    } else if (majors === 0) {
      lines.push("Không có lá Ẩn Chính nào — tình huống nằm trong tầm kiểm soát và phụ thuộc nhiều vào lựa chọn hằng ngày của bạn.");
    }

    const suitCount = new Map<string, { suit: Suit; n: number }>();
    for (const { card } of cards) {
      if (!card.suit) continue;
      const e = suitCount.get(card.suit.key) ?? { suit: card.suit, n: 0 };
      e.n++;
      suitCount.set(card.suit.key, e);
    }
    const ranked = [...suitCount.values()].sort((a, b) => b.n - a.n);
    const top = ranked[0];
    if (top && top.n >= 2 && ranked[1]?.n !== top.n) {
      lines.push(`Bộ ${top.suit.nameVi} (${top.suit.nameEn}) xuất hiện nhiều nhất — trọng tâm nằm ở ${top.suit.theme}.`);
    }

    const reversed = cards.filter((c) => c.reversed).length;
    if (reversed / total >= 0.5) {
      lines.push("Nhiều lá ngược cho thấy năng lượng đang bị cản trở — hãy nhìn lại điều gì khiến bạn chưa thể tiến lên.");
    }
  }

  const last = cards[total - 1];
  lines.push(
    total === 1
      ? `Lá ${last.card.nameVi} mang đến thông điệp về ${last.keywords.join(", ")}.`
      : `Lá cuối cùng (${last.position.name}) là ${last.card.nameVi}${last.reversed ? " ngược" : ""}, hướng tới ${last.keywords.join(", ")}.`,
  );
  lines.push(topic.advice);
  return lines;
}
