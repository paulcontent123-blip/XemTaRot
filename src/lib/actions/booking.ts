"use server";

import { after } from "next/server";
import { z } from "zod";
import { getSessionToken } from "@/lib/auth";
import { rateLimit, RATE_LIMITED_MESSAGE } from "@/lib/rate-limit";
import { notifyBookingCreated } from "@/lib/notify/transactional";
import { db } from "@/lib/supabase/server";

export type BookedSlot = { d: string; t: string };

/** Khung giờ đã có người đặt của Reader (không kèm thông tin khách). */
export async function getBookedSlotsAction(reader: string): Promise<BookedSlot[]> {
  const { data, error } = await db().rpc("app_booked_slots", { p_reader: reader });
  if (error) {
    console.error("app_booked_slots:", error.message);
    return [];
  }
  return data as unknown as BookedSlot[];
}

const schema = z.object({
  reader: z.string().min(1),
  plan: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  name: z.string().trim().min(2, "Vui lòng nhập họ tên").max(100),
  phone: z
    .string()
    .transform((s) => s.replace(/[\s.\-()]/g, ""))
    .pipe(z.string().regex(/^\+?\d{9,12}$/, "Số Zalo / điện thoại không hợp lệ")),
  topic: z.string().max(20).optional(),
  notes: z.string().trim().max(1000, "Ghi chú tối đa 1000 ký tự").optional(),
  email: z.union([z.literal(""), z.email("Email không hợp lệ").max(254)]).optional(),
  voucher: z.string().trim().max(30).optional(),
  ref: z.string().trim().max(60).optional(),
});

export type BookingResult = { ok: true; id: string; voucher: boolean } | { ok: false; error: string; fieldErrors?: Record<string, string>; slotTaken?: boolean };

const ERRORS: Record<string, string> = {
  slot_taken: "Khung giờ này vừa có người đặt. Vui lòng chọn khung giờ khác.",
  past: "Khung giờ này đã qua hoặc quá gần. Bạn cần đặt trước giờ hẹn ít nhất vài giờ, vui lòng chọn khung giờ khác.",
  rate: "Số điện thoại này đã đặt nhiều lịch trong 24 giờ qua. Vui lòng liên hệ để được hỗ trợ.",
  voucher_plan: "Mã quà tặng chỉ dùng cho gói của quà. Hãy chọn đúng gói hoặc bỏ mã để đặt lịch bình thường.",
  voucher: "Mã quà tặng không còn dùng được (đã hết buổi, hết hạn hoặc không đúng). Vui lòng kiểm tra lại mã.",
  invalid: "Thông tin đặt lịch không hợp lệ. Vui lòng tải lại trang và thử lại.",
};

export async function createBookingAction(input: unknown): Promise<BookingResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { ok: false, error: "Vui lòng kiểm tra lại thông tin.", fieldErrors };
  }
  const v = parsed.data;
  if (!(await rateLimit("booking", 10, 3600))) return { ok: false, error: RATE_LIMITED_MESSAGE };
  const { data, error } = await db().rpc("app_create_booking", {
    p_reader: v.reader,
    p_plan: v.plan,
    p_date: v.date,
    p_time: v.time,
    p_name: v.name,
    p_phone: v.phone,
    p_topic: v.topic ?? "",
    p_notes: v.notes ?? "",
    p_token: (await getSessionToken()) ?? "",
    p_voucher: v.voucher ?? "",
  });
  if (error) {
    console.error("app_create_booking:", error.message);
    return { ok: false, error: "Đặt lịch không thành công, vui lòng thử lại sau." };
  }
  const res = data as unknown as { id?: string; voucher?: boolean; error?: string };
  if (!res.id) return { ok: false, error: ERRORS[res.error ?? "invalid"] ?? ERRORS.invalid, slotTaken: res.error === "slot_taken" };
  // Đặt lịch qua link affiliate của Reader (/<slug>?ref) → gắn lịch với link để tính hoa hồng.
  if (v.ref && /^[a-z0-9-]{2,60}$/.test(v.ref)) await db().rpc("app_booking_set_ref", { p_booking: res.id, p_ref: v.ref });
  // Khách vãng lai để lại email → lưu vào lịch để gửi xác nhận (khách đã đăng nhập thì dùng email tài khoản).
  if (v.email) await db().rpc("app_booking_set_email", { p_booking: res.id, p_email: v.email });
  const bookingId = res.id;
  after(() => notifyBookingCreated(bookingId));
  return { ok: true, id: res.id, voucher: !!res.voucher };
}

export type VoucherInfo = { planSlug: string; planName: string; remaining: number; expiresAt: string; packageName: string };
export type VoucherResult = { ok: true; voucher: VoucherInfo } | { ok: false; error: string };

const VOUCHER_ERRORS: Record<string, string> = {
  invalid: "Không tìm thấy mã quà tặng này. Vui lòng kiểm tra lại.",
  used: "Mã quà tặng này đã dùng hết số buổi.",
  expired: "Mã quà tặng này đã hết hạn sử dụng.",
};

/** Kiểm tra mã quà tặng người nhận nhập ở bước đặt lịch (không tiêu buổi — chỉ trừ khi đặt lịch thành công). */
export async function checkVoucherAction(code: string): Promise<VoucherResult> {
  const c = String(code ?? "").trim().slice(0, 30);
  if (!c) return { ok: false, error: VOUCHER_ERRORS.invalid };
  const { data, error } = await db().rpc("app_gift_check", { p_code: c });
  if (error) {
    console.error("app_gift_check:", error.message);
    return { ok: false, error: "Chưa kiểm tra được mã, vui lòng thử lại." };
  }
  const res = data as unknown as { ok?: boolean; error?: string; plan_slug: string; plan_name: string; remaining: number; expires_at: string; package_name: string };
  if (!res.ok) return { ok: false, error: VOUCHER_ERRORS[res.error ?? "invalid"] ?? VOUCHER_ERRORS.invalid };
  return { ok: true, voucher: { planSlug: res.plan_slug, planName: res.plan_name, remaining: res.remaining, expiresAt: res.expires_at, packageName: res.package_name } };
}
