import "server-only";
import { serverSecret } from "@/lib/server-secret";
import { db } from "@/lib/supabase/server";

/**
 * Zalo ZNS (tin nhắn mẫu gửi theo số điện thoại) qua Zalo OA — CHUẨN BỊ SẴN, chưa kích hoạt: chưa có khóa nên chưa từng chạy thử với Zalo thật.
 *
 * Xác thực (chọn một cách):
 *   A. Tự làm mới token (khuyên dùng): ZALO_APP_ID + ZALO_APP_SECRET + ZALO_REFRESH_TOKEN (refresh token lần đầu lấy từ Zalo; sau đó hệ thống
 *      tự lưu refresh token mới vào bảng zalo_tokens mỗi lần làm mới, ZALO_REFRESH_TOKEN chỉ dùng để khởi tạo).
 *   B. ZALO_ACCESS_TOKEN cố định (hết hạn sau ~1 giờ, chỉ để thử nhanh).
 * Mẫu tin ZNS (phải được Zalo duyệt trước), điền ID vào .env; tham số đặt ĐÚNG tên như dưới:
 *   ZALO_ZNS_GIFT_TEMPLATE_ID     thiệp quà tặng:    recipient_name, sender_name, voucher_code, expires_at, card_url
 *   ZALO_ZNS_BOOKING_TEMPLATE_ID  xác nhận lịch hẹn: customer_name, reader_name, session_time, plan_name, booking_url
 * Thiếu cấu hình thì mọi hàm gửi trả về notConfigured, không ném lỗi.
 */
const API = "https://business.openapi.zalo.me/message/template";
const OAUTH = "https://oauth.zaloapp.com/v4/oa/access_token";

const canRefresh = () => !!(process.env.ZALO_APP_ID && process.env.ZALO_APP_SECRET && process.env.ZALO_REFRESH_TOKEN);
/** Đã có cách xác thực với Zalo (chưa nói tới mẫu tin). */
export const zaloAuthConfigured = () => canRefresh() || !!process.env.ZALO_ACCESS_TOKEN;
/** Gửi được thiệp quà tặng. */
export const zaloConfigured = () => zaloAuthConfigured() && !!process.env.ZALO_ZNS_GIFT_TEMPLATE_ID;
/** Gửi được tin xác nhận lịch hẹn. */
export const zaloBookingConfigured = () => zaloAuthConfigured() && !!process.env.ZALO_ZNS_BOOKING_TEMPLATE_ID;

export type ZaloResult = { ok: true } | { ok: false; error: string; notConfigured?: boolean };

/** 0912345678 / +84912345678 → 84912345678 (định dạng Zalo yêu cầu). */
function toZaloPhone(phone: string) {
  const d = phone.replace(/[^\d]/g, "");
  return d.startsWith("84") ? d : d.replace(/^0/, "84");
}

type Tokens = { access_token: string; refresh_token: string; expires_at: string };
let refreshing: Promise<string | null> | null = null;

/** Làm mới access token bằng refresh token (lấy ở DB, chưa có thì dùng ZALO_REFRESH_TOKEN) rồi lưu cặp token mới. Dùng chung một lần gọi khi nhiều yêu cầu cùng lúc. */
function refreshAccessToken(): Promise<string | null> {
  refreshing ??= (async () => {
    try {
      const { data } = await db().rpc("system_zalo_token_get", { p_secret: serverSecret() });
      const stored = data as unknown as Tokens | null;
      const refresh = stored?.refresh_token || process.env.ZALO_REFRESH_TOKEN;
      if (!refresh) return null;
      const res = await fetch(OAUTH, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", secret_key: process.env.ZALO_APP_SECRET as string },
        body: new URLSearchParams({ app_id: process.env.ZALO_APP_ID as string, grant_type: "refresh_token", refresh_token: refresh }),
        signal: AbortSignal.timeout(15_000),
      });
      const t = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; expires_in?: string | number; error?: number; error_name?: string; error_reason?: string };
      if (!t.access_token || !t.refresh_token) {
        console.error("Zalo refresh token:", t.error_name ?? t.error_reason ?? `HTTP ${res.status}`);
        return null;
      }
      const expiresAt = new Date(Date.now() + (Number(t.expires_in) || 3600) * 1000).toISOString();
      const saved = await db().rpc("system_zalo_token_set", { p_secret: serverSecret(), p_access: t.access_token, p_refresh: t.refresh_token, p_expires_at: expiresAt });
      if (saved.error) console.error("system_zalo_token_set:", saved.error.message); // refresh token cũ đã bị Zalo thu hồi: lưu hỏng thì phải lấy lại bằng tay
      return t.access_token;
    } catch (e) {
      console.error("Zalo refresh token:", e instanceof Error ? e.message : e);
      return null;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

/** Access token còn dùng được (còn hạn > 2 phút), tự làm mới khi cần. */
async function accessToken(): Promise<string | null> {
  if (canRefresh()) {
    const { data } = await db().rpc("system_zalo_token_get", { p_secret: serverSecret() });
    const t = data as unknown as Tokens | null;
    if (t && new Date(t.expires_at).getTime() - Date.now() > 120_000) return t.access_token;
    return refreshAccessToken();
  }
  return process.env.ZALO_ACCESS_TOKEN ?? null;
}

type ZnsBody = { phone: string; template_id: string; template_data: Record<string, string>; tracking_id: string };

async function post(token: string, body: ZnsBody) {
  const res = await fetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json", access_token: token },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: number; message?: string };
  return { res, data };
}

/** Gửi một tin ZNS theo mẫu. Token hết hạn (mã -124) thì làm mới và thử lại một lần. */
async function sendZns(templateId: string | undefined, phone: string, templateData: Record<string, string>, trackingId: string): Promise<ZaloResult> {
  if (!templateId || !zaloAuthConfigured()) return { ok: false, error: "Chưa kích hoạt Zalo (thiếu khóa hoặc ID mẫu tin ZNS trong .env).", notConfigured: true };
  try {
    const body: ZnsBody = { phone: toZaloPhone(phone), template_id: templateId, template_data: templateData, tracking_id: trackingId };
    let token = await accessToken();
    if (!token) return { ok: false, error: "Không lấy được access token Zalo (kiểm tra ZALO_APP_ID / ZALO_APP_SECRET / refresh token)." };
    let { res, data } = await post(token, body);
    if (canRefresh() && (data.error === -124 || data.error === -216)) {
      token = await refreshAccessToken();
      if (token) ({ res, data } = await post(token, body));
    }
    if (!res.ok || (data.error ?? 0) !== 0) return { ok: false, error: `Zalo: ${data.message ?? `HTTP ${res.status}`} (mã ${data.error ?? res.status})` };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? `Không gọi được Zalo: ${e.message}` : "Không gọi được Zalo." };
  }
}

export function sendZaloGiftCard(opts: {
  phone: string;
  recipientName: string | null;
  senderName: string;
  code: string;
  expiresAt: string | null;
  cardUrl: string;
  trackingId: string;
}): Promise<ZaloResult> {
  return sendZns(
    process.env.ZALO_ZNS_GIFT_TEMPLATE_ID,
    opts.phone,
    {
      recipient_name: opts.recipientName || "bạn",
      sender_name: opts.senderName,
      voucher_code: opts.code,
      expires_at: opts.expiresAt ? new Date(opts.expiresAt).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "",
      card_url: opts.cardUrl,
    },
    opts.trackingId,
  );
}

/** Tin xác nhận lịch hẹn gửi cho khách (số điện thoại khách nhập khi đặt lịch). */
export function sendZaloBookingConfirmed(opts: {
  phone: string;
  customerName: string;
  readerName: string;
  sessionTime: string;
  planName: string;
  bookingUrl: string;
  trackingId: string;
}): Promise<ZaloResult> {
  return sendZns(
    process.env.ZALO_ZNS_BOOKING_TEMPLATE_ID,
    opts.phone,
    { customer_name: opts.customerName, reader_name: opts.readerName, session_time: opts.sessionTime, plan_name: opts.planName, booking_url: opts.bookingUrl },
    opts.trackingId,
  );
}
