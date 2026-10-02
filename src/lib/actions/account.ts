"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { getSession, getSessionToken } from "@/lib/auth";
import { getMyBookings } from "@/lib/data/booking";
import { notifyBookingSelfService, notifyNewFeedback } from "@/lib/notify/transactional";
import { db } from "@/lib/supabase/server";

export type AccountFormState = { ok?: boolean; error?: string; message?: string; fieldErrors?: Record<string, string>; values?: Record<string, string> };

const LOGIN_AGAIN = "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const i of issues) out[String(i.path[0])] ??= i.message;
  return out;
}

// ── Hồ sơ ────────────────────────────────────────────────────
const profileSchema = z.object({ name: z.string().trim().min(2, "Vui lòng nhập họ tên").max(100, "Họ tên quá dài") });

/** Sửa tên hiển thị (email là danh tính đăng nhập nên không đổi ở đây). */
export async function updateProfileAction(_prev: AccountFormState, formData: FormData): Promise<AccountFormState> {
  const session = await getSession();
  if (!session) return { error: LOGIN_AGAIN };
  const values = { name: String(formData.get("name") ?? "") };
  const parsed = profileSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues), values };

  const { data, error } = await db().rpc("app_update_profile", { p_token: (await getSessionToken()) ?? "", p_name: parsed.data.name });
  if (error) {
    console.error("app_update_profile:", error.message);
    return { error: "Không lưu được, vui lòng thử lại sau.", values };
  }
  if (!(data as { ok?: boolean }).ok) return { error: "Tên không hợp lệ.", values };
  revalidatePath("/tai-khoan", "layout");
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Đã lưu thông tin.", values: { name: parsed.data.name } };
}

// ── Đổi mật khẩu ─────────────────────────────────────────────
const passwordSchema = z
  .object({
    old: z.string().min(1, "Vui lòng nhập mật khẩu hiện tại"),
    password: z.string().min(8, "Mật khẩu mới tối thiểu 8 ký tự").max(72, "Mật khẩu tối đa 72 ký tự"),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, { path: ["confirm"], message: "Mật khẩu nhập lại không khớp" })
  .refine((d) => d.password !== d.old, { path: ["password"], message: "Mật khẩu mới phải khác mật khẩu hiện tại" });

const PASSWORD_ERRORS: Record<string, string> = {
  login: LOGIN_AGAIN,
  wrong_password: "Mật khẩu hiện tại không đúng.",
  weak_password: "Mật khẩu mới phải từ 8 đến 72 ký tự.",
  locked: "Bạn đã nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.",
};

/** Đổi mật khẩu khi đã đăng nhập; các thiết bị khác bị đăng xuất, phiên hiện tại giữ nguyên. */
export async function changePasswordAction(_prev: AccountFormState, formData: FormData): Promise<AccountFormState> {
  const parsed = passwordSchema.safeParse({ old: formData.get("old") ?? "", password: formData.get("password") ?? "", confirm: formData.get("confirm") ?? "" });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues) };

  const { data, error } = await db().rpc("app_change_password", { p_token: (await getSessionToken()) ?? "", p_old: parsed.data.old, p_new: parsed.data.password });
  if (error) {
    console.error("app_change_password:", error.message);
    return { error: "Không đổi được mật khẩu, vui lòng thử lại sau." };
  }
  const res = data as { ok?: boolean; error?: string };
  if (!res.ok) return { error: PASSWORD_ERRORS[res.error ?? ""] ?? "Không đổi được mật khẩu." };
  return { ok: true, message: "Đã đổi mật khẩu. Các thiết bị khác đã được đăng xuất." };
}

// ── Lịch đã đặt: tự hủy / đổi lịch ───────────────────────────
const UUID = /^[0-9a-f-]{36}$/i;
export type BookingChangeResult = { ok: true; paid?: boolean } | { ok: false; error: string };

const BOOKING_ERRORS: Record<string, string> = {
  login: LOGIN_AGAIN,
  not_found: "Không tìm thấy lịch đặt này.",
  state: "Lịch này không còn có thể thay đổi (đã hoàn tất hoặc đã hủy). Vui lòng tải lại trang.",
  too_late: "Chỉ đổi / hủy được trước giờ hẹn ít nhất 24 giờ. Vui lòng nhắn Zalo để được hỗ trợ.",
  limit: "Bạn đã đổi lịch tối đa 2 lần. Vui lòng nhắn Zalo để được hỗ trợ.",
  invalid: "Khung giờ không hợp lệ. Vui lòng chọn lại.",
  past: "Khung giờ này đã qua hoặc quá gần. Vui lòng chọn khung giờ khác.",
  same: "Đây đang là khung giờ hiện tại của bạn. Hãy chọn khung giờ khác.",
  slot_taken: "Khung giờ này vừa có người đặt. Vui lòng chọn khung giờ khác.",
};

/** Khách tự hủy lịch của mình (trước giờ hẹn ≥ 24 giờ). Đã thanh toán thì admin được báo để hoàn tiền. */
export async function cancelMyBookingAction(id: string): Promise<BookingChangeResult> {
  if (!UUID.test(id)) return { ok: false, error: BOOKING_ERRORS.not_found };
  const { data, error } = await db().rpc("app_booking_cancel", { p_token: (await getSessionToken()) ?? "", p_id: id });
  if (error) {
    console.error("app_booking_cancel:", error.message);
    return { ok: false, error: "Không hủy được lịch, vui lòng thử lại sau." };
  }
  const res = data as { ok?: boolean; error?: string; paid?: boolean };
  if (!res.ok) return { ok: false, error: BOOKING_ERRORS[res.error ?? ""] ?? BOOKING_ERRORS.state };
  revalidatePath("/tai-khoan/lich-hen");
  revalidatePath("/dat-lich"); // khung giờ được mở lại
  revalidatePath("/admin/bookings");
  const paid = !!res.paid;
  after(() => notifyBookingSelfService(id, "cancelled", { paid }));
  return { ok: true, paid };
}

/** Khách đổi lịch sang khung giờ khác (cùng Reader, cùng gói). */
export async function rescheduleMyBookingAction(id: string, date: string, time: string): Promise<BookingChangeResult> {
  if (!UUID.test(id) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return { ok: false, error: BOOKING_ERRORS.invalid };
  const token = (await getSessionToken()) ?? "";
  const old = (await getMyBookings(token)).find((b) => b.id === id);
  const { data, error } = await db().rpc("app_booking_reschedule", { p_token: token, p_id: id, p_date: date, p_time: time });
  if (error) {
    console.error("app_booking_reschedule:", error.message);
    return { ok: false, error: "Không đổi được lịch, vui lòng thử lại sau." };
  }
  const res = data as { ok?: boolean; error?: string };
  if (!res.ok) return { ok: false, error: BOOKING_ERRORS[res.error ?? ""] ?? BOOKING_ERRORS.invalid };
  revalidatePath("/tai-khoan/lich-hen");
  revalidatePath("/dat-lich");
  revalidatePath("/admin/bookings");
  const from = old ? `${old.time} ngày ${old.date.split("-").reverse().join("/")}` : undefined;
  after(() => notifyBookingSelfService(id, "rescheduled", { from }));
  return { ok: true };
}

const RATE_ERRORS: Record<string, string> = {
  login: "Vui lòng đăng nhập để đánh giá.",
  not_found: "Không tìm thấy lịch hẹn này.",
  state: "Bạn đánh giá được khi lịch đã hoàn tất, hoặc đã được xác nhận và buổi xem đã kết thúc.",
  exists: "Bạn đã đánh giá buổi xem này rồi.",
  invalid: "Số sao hoặc nhận xét không hợp lệ (nhận xét tối đa 500 ký tự).",
};

/** Khách chấm sao + nhận xét sau khi buổi xem đã qua giờ (một lịch một đánh giá). noShow = Reader không vào phòng → đánh giá chờ admin xem xét. */
export async function rateBookingAction(id: string, stars: number, comment: string, noShow = false): Promise<{ ok: true; review: boolean } | { ok: false; error: string }> {
  if (!UUID.test(id) || !Number.isInteger(stars) || stars < 1 || stars > 5) return { ok: false, error: RATE_ERRORS.invalid };
  const { data, error } = await db().rpc("app_rate_booking", { p_token: (await getSessionToken()) ?? "", p_booking: id, p_stars: stars, p_comment: comment.trim().slice(0, 500), p_no_show: noShow });
  if (error) {
    console.error("app_rate_booking:", error.message);
    return { ok: false, error: "Không gửi được đánh giá, vui lòng thử lại sau." };
  }
  const res = data as { ok?: boolean; error?: string };
  if (!res.ok) return { ok: false, error: RATE_ERRORS[res.error ?? ""] ?? RATE_ERRORS.invalid };
  revalidatePath("/tai-khoan/lich-hen");
  revalidatePath("/");
  revalidatePath("/dat-lich");
  revalidatePath("/admin/danh-gia");
  if (noShow) {
    revalidatePath("/admin/phan-hoi");
    after(() => notifyNewFeedback("no_show", id));
  }
  return { ok: true, review: noShow };
}

const FEEDBACK_ERRORS: Record<string, string> = {
  login: "Vui lòng đăng nhập để gửi phản hồi.",
  invalid: "Hãy chọn loại vấn đề và mô tả từ 10 đến 1000 ký tự.",
  not_found: "Không tìm thấy lịch hẹn này.",
  rate: "Bạn đã gửi quá nhiều phản hồi trong 24 giờ qua. Vui lòng thử lại sau hoặc nhắn Zalo cho chúng tôi.",
};

/** Khách phản ánh vấn đề cần giải quyết (gắn với một lịch của mình hoặc chung); admin được báo qua email. */
export async function createFeedbackAction(bookingId: string | null, category: string, content: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (bookingId && !UUID.test(bookingId)) return { ok: false, error: FEEDBACK_ERRORS.not_found };
  const { data, error } = await db().rpc("app_create_feedback", {
    p_token: (await getSessionToken()) ?? "",
    p_booking: (bookingId ?? null) as unknown as string,
    p_category: category,
    p_content: content.trim().slice(0, 1000),
  });
  if (error) {
    console.error("app_create_feedback:", error.message);
    return { ok: false, error: "Không gửi được phản hồi, vui lòng thử lại sau." };
  }
  const res = data as { ok?: boolean; id?: string; error?: string };
  if (!res.ok) return { ok: false, error: FEEDBACK_ERRORS[res.error ?? ""] ?? FEEDBACK_ERRORS.invalid };
  revalidatePath("/tai-khoan/lich-hen");
  revalidatePath("/admin/phan-hoi");
  const id = res.id;
  if (id) after(() => notifyNewFeedback(category, bookingId ?? undefined));
  return { ok: true };
}
