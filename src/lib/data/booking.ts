import "server-only";
import { cache } from "react";
import { db, unwrap } from "@/lib/supabase/server";

export type BookingPlan = {
  slug: string;
  icon: string;
  name: string;
  timeLabel: string;
  price: number;
  originalPrice: number | null;
  isHot: boolean;
  features: string[];
};

export const getBookingPlans = cache(async (): Promise<BookingPlan[]> => {
  const rows = unwrap(await db().from("booking_plans").select("*").order("sort_order"), "bảng booking_plans");
  return rows.map((r) => ({
    slug: r.slug,
    icon: r.icon,
    name: r.name,
    timeLabel: r.time_label,
    price: r.price,
    originalPrice: r.original_price,
    isHot: r.is_hot,
    features: r.features,
  }));
});

export type MyBooking = {
  id: string;
  reader: string;
  reader_slug: string;
  plan: string;
  amount: number;
  date: string;
  time: string;
  status: "pending" | "confirmed" | "done" | "cancelled";
  created_at: string;
  /** Còn đổi / hủy được (chưa hoàn tất và còn ≥ 24 giờ trước giờ hẹn). */
  can_change: boolean;
  reschedule_count: number;
  /** Số sao khách đã chấm cho buổi này (null = chưa đánh giá). */
  my_stars: number | null;
  /** Buổi xem đã kết thúc (qua giờ bắt đầu + thời lượng gói). */
  ended: boolean;
  /** Đánh giá được ngay: đã xác nhận / hoàn tất, đã qua giờ, chưa đánh giá. */
  can_rate: boolean;
};

export const BOOKING_STATUS_LABEL: Record<MyBooking["status"], string> = {
  pending: "Chờ xác nhận",
  confirmed: "Đã xác nhận",
  done: "Hoàn tất",
  cancelled: "Đã hủy",
};

/** Lịch đã đặt của người đang đăng nhập (qua hàm kiểm tra token phiên). */
export async function getMyBookings(token: string): Promise<MyBooking[]> {
  const { data, error } = await db().rpc("app_my_bookings", { p_token: token });
  if (error) throw new Error(`Không đọc được lịch đã đặt: ${error.message}`);
  return data as unknown as MyBooking[];
}

/** Khung giờ mỗi ngày + số ngày có thể đặt (bảng site_settings). */
export const getBookingConfig = cache(async () => {
  const rows = unwrap(await db().from("site_settings").select("key, value").in("key", ["booking_slot_times", "booking_days_ahead", "booking_min_lead_hours", "booking_hold_hours"]), "bảng site_settings");
  const get = (k: string) => rows.find((r) => r.key === k)?.value ?? "";
  return {
    times: get("booking_slot_times").split(",").map((t) => t.trim()).filter(Boolean),
    daysAhead: Number.parseInt(get("booking_days_ahead"), 10) || 7,
    /** Phải đặt / đổi lịch trước giờ hẹn ít nhất bấy nhiêu giờ. */
    minLeadHours: Number.parseInt(get("booking_min_lead_hours"), 10) || 5,
    /** Lịch chưa thanh toán giữ khung giờ tối đa bấy nhiêu giờ. */
    holdHours: Number.parseInt(get("booking_hold_hours"), 10) || 2,
  };
});

export const FEEDBACK_CATEGORY: Record<string, string> = {
  no_show: "Reader không vào phòng / không liên hệ",
  quality: "Chất lượng buổi xem",
  payment: "Thanh toán / hoàn tiền",
  technical: "Lỗi kỹ thuật",
  other: "Vấn đề khác",
};
export const FEEDBACK_STATUS: Record<string, string> = { new: "Đã gửi", processing: "Đang xử lý", resolved: "Đã giải quyết" };

export type MyFeedback = {
  id: string;
  category: string;
  content: string;
  status: "new" | "processing" | "resolved";
  admin_reply: string | null;
  created_at: string;
  booking: { date: string; time: string; reader: string } | null;
};

export async function getMyFeedback(token: string): Promise<MyFeedback[]> {
  const { data, error } = await db().rpc("app_my_feedback", { p_token: token });
  if (error) throw new Error(`Không đọc được phản hồi: ${error.message}`);
  return data as unknown as MyFeedback[];
}
