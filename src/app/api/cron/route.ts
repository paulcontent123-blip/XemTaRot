import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { summarizeDueConsults } from "@/lib/ai/consult-engine";
import { notifyBookingExpired, notifyPaymentsAwaiting, notifyPlanExpiring, type AwaitingPayment } from "@/lib/notify/transactional";
import { serverSecret } from "@/lib/server-secret";
import { db } from "@/lib/supabase/server";

// Chạy theo lịch, luôn dựng theo từng request, không cache.
export const dynamic = "force-dynamic";

/** Đơn chưa thanh toán hết hạn sau bao nhiêu giờ. */
const ORDER_TTL_HOURS = 24;

/** Đơn khách đã báo chuyển khoản mà admin chưa duyệt sau bao nhiêu giờ thì nhắc admin. */
const AWAITING_REMIND_HOURS = 2;

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return null; // chưa cấu hình
  const given = req.headers.get("authorization") ?? "";
  const want = `Bearer ${secret}`;
  return given.length === want.length && timingSafeEqual(Buffer.from(given), Buffer.from(want));
}

/**
 * Việc định kỳ — gọi mỗi giờ với header `Authorization: Bearer <CRON_SECRET>` (Vercel Cron tự gửi header này khi có biến CRON_SECRET;
 * trên VPS dùng crontab / cron-job.org). Mỗi việc idempotent nên gọi dư cũng an toàn:
 *   1. hủy đơn + lịch chưa thanh toán quá 24 giờ (mở lại khung giờ, báo khách);
 *   2. nhắc khách có gói trả phí hết hạn trong vòng 1 ngày;
 *   4. tóm tắt các phiên tư vấn đã kết thúc mà chưa có bản tóm tắt (tối đa 5 phiên mỗi lần);
 *   3. nhắc admin các đơn khách đã báo chuyển khoản quá 2 giờ mà chưa được duyệt (chỉ nhắc, không tự hủy).
 */
export async function GET(req: Request) {
  const ok = authorized(req);
  if (ok === null) return NextResponse.json({ message: "CRON_SECRET chưa được cấu hình" }, { status: 503 });
  if (!ok) return NextResponse.json({ message: "unauthorized" }, { status: 401 });

  const result = { expiredOrders: 0, expiredBookings: 0, reminders: 0, awaitingReminded: 0, consultSummarized: 0 };

  const expired = await db().rpc("system_expire_payments", { p_secret: serverSecret(), p_hours: ORDER_TTL_HOURS });
  if (expired.error) console.error("system_expire_payments:", expired.error.message);
  else {
    const r = expired.data as { payments?: number; bookings?: string[] };
    result.expiredOrders = r.payments ?? 0;
    result.expiredBookings = r.bookings?.length ?? 0;
    for (const id of r.bookings ?? []) await notifyBookingExpired(id);
  }

  const due = await db().rpc("system_plans_expiring", { p_secret: serverSecret() });
  if (due.error) console.error("system_plans_expiring:", due.error.message);
  else {
    const rows = (due.data ?? []) as unknown as { email: string; name: string | null; plan_name: string; expires_at: string }[];
    for (const u of rows) await notifyPlanExpiring(u.email, u.name, u.plan_name, u.expires_at);
    result.reminders = rows.length;
  }

  const awaiting = await db().rpc("system_payments_awaiting", { p_secret: serverSecret(), p_hours: AWAITING_REMIND_HOURS });
  if (awaiting.error) console.error("system_payments_awaiting:", awaiting.error.message);
  else {
    const list = (awaiting.data ?? []) as unknown as AwaitingPayment[];
    await notifyPaymentsAwaiting(list);
    result.awaitingReminded = list.length;
  }

  result.consultSummarized = await summarizeDueConsults(5);

  return NextResponse.json(result);
}
