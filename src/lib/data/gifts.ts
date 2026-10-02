import "server-only";
import { getSessionToken } from "@/lib/auth";
import { db } from "@/lib/supabase/server";

export type GiftCard = {
  code: string;
  package_name: string;
  icon: string;
  sender_name: string;
  recipient_name: string | null;
  message: string | null;
  sessions_total: number;
  sessions_used: number;
  expires_at: string;
  status: "issued" | "sent" | "redeemed";
  plan_name: string | null;
  plan_time_label: string | null;
};

/** Thiệp quà tặng theo mã voucher (công khai, không lộ thông tin liên hệ). null nếu mã không tồn tại / chưa phát hành. */
export async function getGiftCard(code: string): Promise<GiftCard | null> {
  const { data, error } = await db().rpc("app_gift_card", { p_code: code.slice(0, 30) });
  if (error) throw new Error(`Không đọc được thiệp quà tặng: ${error.message}`);
  return (data as unknown as GiftCard | null) ?? null;
}

export type MyGift = {
  id: string;
  package_name: string;
  amount: number;
  status: "pending" | "issued" | "sent" | "redeemed" | "cancelled";
  recipient_name: string | null;
  recipient_contact: string | null;
  voucher_code: string | null;
  sessions_total: number | null;
  sessions_used: number;
  expires_at: string | null;
  created_at: string;
  /** mã đơn thanh toán đang chờ (nếu quà chưa được xác nhận thanh toán) */
  payment_code: string | null;
};

export async function getMyGifts(): Promise<MyGift[]> {
  const { data, error } = await db().rpc("app_my_gifts", { p_token: (await getSessionToken()) ?? "" });
  if (error) throw new Error(`Không đọc được quà đã tặng: ${error.message}`);
  return data as unknown as MyGift[];
}
