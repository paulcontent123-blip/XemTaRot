import "server-only";
import { getSessionToken } from "@/lib/auth";
import { db } from "@/lib/supabase/server";

export const BOOKING_STATUSES = { pending: "Chờ xác nhận", confirmed: "Đã xác nhận", done: "Hoàn tất", cancelled: "Đã hủy" } as const;
export type BookingStatus = keyof typeof BOOKING_STATUSES;

export type Booking = {
  id: string;
  reader_slug: string;
  reader_name: string;
  plan_slug: string;
  plan_name: string;
  amount: number;
  session_date: string;
  session_time: string;
  name: string;
  phone: string;
  email: string | null;
  topic: string | null;
  topic_name?: string | null;
  notes: string | null;
  admin_note: string | null;
  status: BookingStatus;
  user_id: string | null;
  created_at: string;
  updated_at: string;
};

export type BookingList = { total: number; counts: Record<"all" | BookingStatus, number>; rows: Booking[] };

export const isBookingStatus = (v: unknown): v is BookingStatus => typeof v === "string" && v in BOOKING_STATUSES;

export async function listBookings(opts: { q: string; status: string; page: number; pageSize: number }): Promise<BookingList> {
  const { data, error } = await db().rpc("admin_booking_list", {
    p_token: (await getSessionToken()) ?? "",
    p_q: opts.q || (null as unknown as string),
    p_status: isBookingStatus(opts.status) ? opts.status : (null as unknown as string),
    p_limit: opts.pageSize,
    p_offset: (opts.page - 1) * opts.pageSize,
  });
  if (error) throw new Error(`Không đọc được danh sách đặt lịch: ${error.message}`);
  return data as unknown as BookingList;
}

export async function getBooking(id: string): Promise<Booking | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await db().rpc("admin_booking_get", { p_token: (await getSessionToken()) ?? "", p_id: id });
  if (error) throw new Error(`Không đọc được lịch đặt: ${error.message}`);
  return (data as unknown as Booking | null) ?? null;
}
