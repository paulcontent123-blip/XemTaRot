import "server-only";

/**
 * Gửi email qua Resend (REST API, không cần SDK). Cấu hình trong .env:
 *   RESEND_API_KEY   khóa API (bắt đầu bằng re_…), chỉ dùng phía server
 *   EMAIL_FROM       người gửi, ví dụ: XemTarot <no-reply@xemtarot.com.vn> (domain phải đã xác minh trên Resend)
 *   EMAIL_REPLY_TO   (tùy chọn) địa chỉ nhận phản hồi của khách
 *   RESEND_API_URL   (tùy chọn) mặc định https://api.resend.com — chỉ đổi khi thử với máy chủ giả lập
 * Thiếu RESEND_API_KEY hoặc EMAIL_FROM thì tính năng tự tắt (không lỗi), admin vẫn gửi tay được.
 */
export function emailConfigured() {
  return !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM;
}

export type EmailResult = { ok: true; id: string } | { ok: false; error: string; notConfigured?: boolean };

export async function sendEmail(opts: { to: string; subject: string; html: string; text: string; idempotencyKey?: string }): Promise<EmailResult> {
  if (!emailConfigured()) return { ok: false, error: "Chưa cấu hình email (thiếu RESEND_API_KEY / EMAIL_FROM).", notConfigured: true };

  const base = (process.env.RESEND_API_URL || "https://api.resend.com").replace(/\/$/, "");
  try {
    const res = await fetch(`${base}/emails`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        ...(opts.idempotencyKey ? { "Idempotency-Key": opts.idempotencyKey } : {}),
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [opts.to],
        subject: opts.subject,
        html: opts.html,
        text: opts.text,
        ...(process.env.EMAIL_REPLY_TO ? { reply_to: process.env.EMAIL_REPLY_TO } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
    if (!res.ok || !data.id) return { ok: false, error: `Resend: ${data.message ?? data.name ?? `HTTP ${res.status}`}` };
    return { ok: true, id: data.id };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? `Không gọi được Resend: ${e.message}` : "Không gọi được Resend." };
  }
}
