// Đọc và kiểm tra file nhập lời giải (CSV / Excel). Hàm thuần, không đụng database.

export type ImportRow = { card_slug: string; topic: string; orientation: "upright" | "reversed"; content: string };
export type ImportError = { row: number; message: string };

export const CONTENT_MIN = 20;
export const CONTENT_MAX = 5000;
export const MAX_ROWS = 2000;
export const MAX_FILE_BYTES = 2 * 1024 * 1024;

/** Bỏ dấu + hạ chữ thường để so khớp tên lá / chủ đề / tiêu đề cột. */
export const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** CSV theo RFC 4180 (ô có ngoặc kép, xuống dòng trong ô). Tự nhận dấu phân cách , ; hoặc tab (Excel tiếng Việt hay xuất dấu ;). */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const delim = [",", ";", "\t"].map((d) => [d, firstLine.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) {
      row.push(cell);
      cell = "";
    }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

const HEADERS: Record<"card" | "topic" | "orientation" | "content", string[]> = {
  card: ["card", "la bai", "ten la", "slug", "card slug"],
  topic: ["topic", "chu de"],
  orientation: ["orientation", "chieu", "chieu la bai", "xuoi nguoc"],
  content: ["content", "loi giai", "noi dung", "meaning"],
};

type Lookup = {
  cards: { slug: string; nameEn: string; nameVi: string }[];
  topics: { key: string; slug: string; name: string }[];
};

/** Chuyển bảng thô (dòng đầu là tiêu đề) thành các dòng hợp lệ + danh sách lỗi theo số dòng trong file. */
export function validateRows(table: (string | null | undefined)[][], lookup: Lookup): { rows: ImportRow[]; errors: ImportError[]; total: number } {
  const errors: ImportError[] = [];
  const [head, ...body] = table;
  if (!head) return { rows: [], errors: [{ row: 1, message: "File trống." }], total: 0 };

  const col = {} as Record<keyof typeof HEADERS, number>;
  const heads = head.map((h) => fold(String(h ?? "")));
  for (const k of Object.keys(HEADERS) as (keyof typeof HEADERS)[]) {
    col[k] = heads.findIndex((h) => HEADERS[k].includes(h));
  }
  const missing = (["card", "topic", "content"] as const).filter((k) => col[k] < 0);
  if (missing.length) {
    const label = { card: "card (lá bài)", topic: "topic (chủ đề)", content: "content (lời giải)" };
    return { rows: [], errors: [{ row: 1, message: `Thiếu cột: ${missing.map((k) => label[k]).join(", ")}. Hãy tải file mẫu.` }], total: 0 };
  }

  const cardBy = new Map<string, string>();
  for (const c of lookup.cards) for (const k of [c.slug, c.nameEn, c.nameVi]) cardBy.set(fold(k), c.slug);
  const topicBy = new Map<string, string>();
  for (const t of lookup.topics) for (const k of [t.key, t.slug, t.name]) topicBy.set(fold(k), t.key);

  const rows: ImportRow[] = [];
  const seen = new Map<string, number>();
  let total = 0;
  body.forEach((raw, i) => {
    const row = i + 2; // +1 bỏ dòng tiêu đề, +1 vì đánh số từ 1
    const cell = (k: keyof typeof HEADERS) => (col[k] >= 0 ? String(raw[col[k]] ?? "").trim() : "");
    if (raw.every((c) => String(c ?? "").trim() === "")) return; // dòng trống
    total++;

    const slug = cardBy.get(fold(cell("card")));
    const topic = topicBy.get(fold(cell("topic")));
    const oriRaw = fold(cell("orientation"));
    const orientation = oriRaw === "" || oriRaw === "upright" || oriRaw === "xuoi" ? "upright" : oriRaw === "reversed" || oriRaw === "nguoc" ? "reversed" : null;
    const content = cell("content").replace(/\r\n?/g, "\n");

    if (!slug) return void errors.push({ row, message: `Không tìm thấy lá bài "${cell("card")}".` });
    if (!topic) return void errors.push({ row, message: `Không tìm thấy chủ đề "${cell("topic")}".` });
    if (!orientation) return void errors.push({ row, message: `Chiều lá bài "${cell("orientation")}" không hợp lệ (dùng Xuôi hoặc Ngược).` });
    if (content.length < CONTENT_MIN) return void errors.push({ row, message: `Lời giải quá ngắn (tối thiểu ${CONTENT_MIN} ký tự).` });
    if (content.length > CONTENT_MAX) return void errors.push({ row, message: `Lời giải quá dài (tối đa ${CONTENT_MAX} ký tự).` });

    const key = `${slug}:${topic}:${orientation}`;
    const prev = seen.get(key);
    if (prev) return void errors.push({ row, message: `Trùng với dòng ${prev} trong file (cùng lá, chủ đề, chiều).` });
    seen.set(key, row);
    rows.push({ card_slug: slug, topic, orientation, content });
  });
  return { rows, errors, total };
}
