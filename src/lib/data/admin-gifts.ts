import "server-only";
import { getSessionToken } from "@/lib/auth";
import { db } from "@/lib/supabase/server";

export const GIFT_STATUSES = {
  pending: "Chờ thanh toán",
  issued: "Đã có mã · chờ gửi thiệp",
  sent: "Đã gửi thiệp",
  redeemed: "Đã sử dụng",
  cancelled: "Đã hủy",
} as const;
export type GiftStatus = keyof typeof GIFT_STATUSES;
export const isGiftStatus = (v: unknown): v is GiftStatus => typeof v === "string" && v in GIFT_STATUSES;

export type Gift = {
  id: string;
  package_slug: string;
  package_name: string;
  amount: number;
  sender_name: string;
  sender_phone: string;
  recipient_name: string | null;
  recipient_zalo: string | null;
  recipient_email: string | null;
  message: string | null;
  voucher_code: string | null;
  sessions_total: number | null;
  sessions_used: number;
  expires_at: string | null;
  sent_at: string | null;
  email_sent_at: string | null;
  email_error: string | null;
  zalo_sent_at: string | null;
  zalo_error: string | null;
  plan_name: string | null;
  payment: { code: string; status: "pending" | "paid" | "cancelled"; confirmed: boolean; reject_reason: string | null } | null;
  status: GiftStatus;
  admin_note: string | null;
  created_at: string;
  updated_at: string;
};

export type GiftList = { total: number; counts: Record<"all" | GiftStatus, number>; rows: Gift[] };

export async function listGifts(opts: { q: string; status: string; page: number; pageSize: number }): Promise<GiftList> {
  const { data, error } = await db().rpc("admin_gift_list", {
    p_token: (await getSessionToken()) ?? "",
    p_q: opts.q || (null as unknown as string),
    p_status: isGiftStatus(opts.status) ? opts.status : (null as unknown as string),
    p_limit: opts.pageSize,
    p_offset: (opts.page - 1) * opts.pageSize,
  });
  if (error) throw new Error(`Không đọc được danh sách quà tặng: ${error.message}`);
  return data as unknown as GiftList;
}

export async function getGift(id: string): Promise<Gift | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await db().rpc("admin_gift_get", { p_token: (await getSessionToken()) ?? "", p_id: id });
  if (error) throw new Error(`Không đọc được quà tặng: ${error.message}`);
  return (data as unknown as Gift | null) ?? null;
}
