export type Pick = { slug: string; reversed: boolean };

/** Số nguyên ngẫu nhiên trong [0, max), dùng crypto và loại bỏ modulo bias. */
export function secureRandomInt(max: number): number {
  if (!Number.isInteger(max) || max <= 0) throw new RangeError("max phải là số nguyên dương");
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  let x: number;
  do {
    crypto.getRandomValues(buf);
    x = buf[0];
  } while (x >= limit);
  return x % max;
}

/** Fisher–Yates, trả về mảng mới. */
export function shuffle<T>(items: readonly T[]): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Rút `count` lá không trùng nhau từ bộ bài. */
export function drawCards(deck: readonly string[], count: number, allowReversed: boolean): Pick[] {
  if (count > deck.length) throw new RangeError(`Không thể rút ${count} lá từ bộ ${deck.length} lá`);
  return shuffle(deck)
    .slice(0, count)
    .map((slug) => ({ slug, reversed: allowReversed && secureRandomInt(2) === 1 }));
}
