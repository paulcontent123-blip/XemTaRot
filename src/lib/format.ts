/** 49000 → "49.000đ" */
export function formatVnd(amount: number) {
  return `${amount.toLocaleString("vi-VN")}đ`;
}

/** 49000 → "49k", 1500000 → "1.5tr" (cách viết gọn trong thiết kế gốc) */
export function formatVndShort(amount: number) {
  if (amount >= 1_000_000) return `${+(amount / 1_000_000).toFixed(1)}tr`;
  if (amount >= 1_000) return `${+(amount / 1_000).toFixed(1)}k`;
  return formatVnd(amount);
}

const PERIOD_LABEL: Record<string, string> = { month: "tháng", year: "năm", session: "buổi" };

/** "month" → "tháng" */
export function periodLabel(period: string | null) {
  return period ? (PERIOD_LABEL[period] ?? period) : "";
}

/** ISO → "29/09/2026" (giờ Việt Nam) */
export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
}

/** Số ngày còn lại tới một thời điểm (làm tròn lên, tối thiểu 0). */
export function daysUntil(iso: string) {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));
}
