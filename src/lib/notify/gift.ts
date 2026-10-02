import "server-only";
import { getSessionToken } from "@/lib/auth";
import type { Gift } from "@/lib/data/admin-gifts";
import { serverSecret } from "@/lib/server-secret";
import { db } from "@/lib/supabase/server";
import { SITE } from "@/lib/site";
import { emailConfigured, sendEmail } from "./email";
import { giftCardEmail } from "./gift-card-email";
import { sendZaloGiftCard, zaloConfigured } from "./zalo";

/** sent = gửi thành công · failed = có gửi nhưng lỗi · not_configured = kênh chưa có khóa · no_contact = quà không có thông tin kênh này */
export type ChannelStatus = "sent" | "failed" | "not_configured" | "no_contact";
export type NotifyResult = { ok: boolean; reason?: "no_voucher"; email: ChannelStatus; zalo: ChannelStatus };

/** system = không có phiên admin (webhook MoMo): dùng hàm system_* yêu cầu bí mật máy chủ thay cho phiên admin. */
async function record(system: boolean, token: string, id: string, channel: "email" | "zalo", ok: boolean, error: string | null) {
  const p_error = (error ?? "") as string;
  const { error: e } = system
    ? await db().rpc("system_gift_notify_result", { p_secret: serverSecret(), p_id: id, p_channel: channel, p_ok: ok, p_error })
    : await db().rpc("admin_gift_notify_result", { p_token: token, p_id: id, p_channel: channel, p_ok: ok, p_error });
  if (e) console.error("gift notify result:", e.message);
}

/**
 * Gửi thiệp quà tặng cho người nhận qua các kênh có thông tin + đã cấu hình (email; Zalo khi đã kích hoạt) và ghi kết quả vào quà.
 * Gọi từ Server Action của admin (dùng phiên admin hiện tại). Không ném lỗi: mọi lỗi được trả về trong kết quả.
 * `auto` = gửi tự động ngay sau khi xác nhận thanh toán → dùng Idempotency-Key để không gửi trùng khi thao tác bị lặp.
 */
export async function notifyGiftCard(giftId: string, opts: { auto: boolean; system?: boolean }): Promise<NotifyResult> {
  const system = !!opts.system;
  const token = system ? "" : ((await getSessionToken()) ?? "");
  const none: NotifyResult = { ok: false, email: "no_contact", zalo: "no_contact" };
  try {
    const { data, error } = system ? await db().rpc("system_gift_get", { p_secret: serverSecret(), p_id: giftId }) : await db().rpc("admin_gift_get", { p_token: token, p_id: giftId });
    if (error) throw new Error(error.message);
    const g = data as unknown as Gift | null;
    if (!g || !g.voucher_code || g.status === "cancelled") return { ...none, reason: "no_voucher" };

    const cardUrl = `${SITE.url}/thiep/${g.voucher_code}`;
    const result: NotifyResult = { ok: false, email: "no_contact", zalo: "no_contact" };

    if (g.recipient_email) {
      if (!emailConfigured()) result.email = "not_configured";
      else {
        const mail = giftCardEmail({
          code: g.voucher_code,
          cardUrl,
          senderName: g.sender_name,
          recipientName: g.recipient_name,
          message: g.message,
          packageName: g.package_name,
          planName: g.plan_name,
          sessions: g.sessions_total,
          expiresAt: g.expires_at,
        });
        const sent = await sendEmail({ to: g.recipient_email, ...mail, idempotencyKey: opts.auto ? `gift-card/${g.id}` : undefined });
        result.email = sent.ok ? "sent" : "failed";
        await record(system, token, g.id, "email", sent.ok, sent.ok ? null : sent.error);
      }
    }

    if (g.recipient_zalo) {
      if (!zaloConfigured()) result.zalo = "not_configured";
      else {
        const sent = await sendZaloGiftCard({
          phone: g.recipient_zalo,
          recipientName: g.recipient_name,
          senderName: g.sender_name,
          code: g.voucher_code,
          expiresAt: g.expires_at,
          cardUrl,
          trackingId: `gift-${g.id}`.slice(0, 48),
        });
        result.zalo = sent.ok ? "sent" : "failed";
        await record(system, token, g.id, "zalo", sent.ok, sent.ok ? null : sent.error);
      }
    }

    result.ok = result.email === "sent" || result.zalo === "sent";
    return result;
  } catch (e) {
    console.error("notifyGiftCard:", e instanceof Error ? e.message : e);
    return { ...none, reason: undefined };
  }
}
