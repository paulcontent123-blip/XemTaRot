/** Đọc số trang từ query string (?trang=2). Không hợp lệ → 1. */
export function pageParam(v: string | string[] | undefined) {
  const n = Number.parseInt(String(Array.isArray(v) ? v[0] : (v ?? "")), 10);
  return Number.isInteger(n) && n > 0 ? n : 1;
}

/** Cắt một danh sách đã có đủ trong bộ nhớ thành trang `page` (tự kẹp vào khoảng hợp lệ). */
export function paginate<T>(items: T[], page: number, size: number) {
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / size));
  const p = Math.min(Math.max(1, page), pages);
  return { rows: items.slice((p - 1) * size, p * size), page: p, pages, total };
}

/** Tạo link giữ nguyên các tham số khác, chỉ đổi tham số trang (bỏ tham số khi về trang 1). */
export function pageHref(base: string, params: Record<string, string | number | undefined>, key: string, page: number) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...params, [key]: page > 1 ? page : undefined })) if (v !== undefined && v !== "") q.set(k, String(v));
  const s = q.toString();
  return `${base}${s ? `?${s}` : ""}`;
}

/**
 * Đọc tham số `[[...trang]]` của trang phân trang theo đường dẫn: [] → 1, ["trang", "3"] → 3. Dạng khác (trang/1, trang/abc, thừa đoạn) → null (404).
 * Trang 1 chỉ có một địa chỉ chuẩn (không có /trang/1).
 */
export function pathPage(segments: string[] | undefined): number | null {
  if (!segments || segments.length === 0) return 1;
  if (segments.length !== 2 || segments[0] !== "trang" || !/^\d{1,4}$/.test(segments[1])) return null;
  const n = Number(segments[1]);
  return n >= 2 ? n : null;
}

/** Tham số tĩnh cho `[[...trang]]`: trang 1 + các trang 2…pages. */
export function pathPageParams(pages: number) {
  return [{ trang: [] as string[] }, ...Array.from({ length: Math.max(0, pages - 1) }, (_, i) => ({ trang: ["trang", String(i + 2)] }))];
}
