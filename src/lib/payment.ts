/** Dùng chung cho server + client: ngân hàng hỗ trợ VietQR, dựng link ảnh QR, trạng thái đơn. */

/** Mã ngân hàng theo VietQR (https://api.vietqr.io/v2/banks) — các ngân hàng phổ biến. */
export const BANKS = [
  { code: "VCB", name: "Vietcombank" },
  { code: "MB", name: "MB Bank" },
  { code: "TCB", name: "Techcombank" },
  { code: "ACB", name: "ACB" },
  { code: "BIDV", name: "BIDV" },
  { code: "CTG", name: "VietinBank" },
  { code: "VPB", name: "VPBank" },
  { code: "TPB", name: "TPBank" },
  { code: "STB", name: "Sacombank" },
  { code: "VIB", name: "VIB" },
  { code: "SHB", name: "SHB" },
  { code: "MSB", name: "MSB" },
  { code: "OCB", name: "OCB" },
  { code: "HDB", name: "HDBank" },
  { code: "EIB", name: "Eximbank" },
  { code: "SEAB", name: "SeABank" },
  { code: "LPB", name: "LPBank" },
  { code: "NAB", name: "Nam A Bank" },
  { code: "VBA", name: "Agribank" },
] as const;

export type PaymentKind = "plan" | "booking" | "gift" | "consult";
export type PaymentStatus = "pending" | "paid" | "cancelled" | "refunded";

/** Trạng thái hiển thị: suy ra từ status trong database + việc khách đã bấm "Đã thanh toán" hay chưa. */
export type PaymentState = "unpaid" | "awaiting" | "paid" | "cancelled" | "refunded";

export const PAYMENT_STATE: Record<PaymentState, string> = {
  unpaid: "Chưa thanh toán",
  awaiting: "Đã thanh toán · chờ xác nhận",
  paid: "Đã nhận tiền",
  cancelled: "Đã hủy",
  refunded: "Đã hoàn tiền",
};
export const PAYMENT_STATE_CLASS: Record<PaymentState, string> = { unpaid: "sp-miss", awaiting: "sp-wait", paid: "sp-done", cancelled: "sp-miss", refunded: "sp-wait" };
export const PAYMENT_KIND: Record<PaymentKind, string> = { plan: "Gói AI", booking: "Đặt lịch", gift: "Quà tặng", consult: "Tư vấn" };

export const paymentState = (status: PaymentStatus, confirmed: boolean): PaymentState =>
  status === "pending" ? (confirmed ? "awaiting" : "unpaid") : status;

export const isPaymentState = (v: unknown): v is PaymentState => typeof v === "string" && v in PAYMENT_STATE;

export type MomoWallet = { phone: string; owner_name: string; qr_url: string | null };
export type BankAccount = { bank_code: string; bank_name: string; account_no: string; account_name: string };

/** Ảnh QR VietQR đã điền sẵn số tiền + nội dung (img.vietqr.io, không cần khóa API). */
export function vietQrUrl(acc: BankAccount, amount: number, content: string) {
  const q = new URLSearchParams({ amount: String(amount), addInfo: content, accountName: acc.account_name });
  return `https://img.vietqr.io/image/${acc.bank_code}-${acc.account_no}-compact2.png?${q}`;
}
