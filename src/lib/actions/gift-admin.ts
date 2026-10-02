"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessionToken, requireAdmin } from "@/lib/auth";
import { notifyGiftCard } from "@/lib/notify/gift";
import { getGift, isGiftStatus } from "@/lib/data/admin-gifts";
import { db } from "@/lib/supabase/server";

const LIST = "/admin/gifts";
const UUID = /^[0-9a-f-]{36}$/i;

export async function updateGiftAction(formData: FormData) {
  await requireAdmin(); // Server Action là endpoint công khai: luôn kiểm tra quyền ở đây.
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  const note = String(formData.get("note") ?? "").slice(0, 2000);
  if (!UUID.test(id) || !isGiftStatus(status)) redirect(`${LIST}?saved=error`);

  const { data, error } = await db().rpc("admin_gift_update", { p_token: (await getSessionToken()) ?? "", p_id: id, p_status: status, p_note: note });
  const res = data as unknown as { ok?: boolean } | null;
  if (error || !res?.ok) {
    if (error) console.error("admin_gift_update:", error.message);
    redirect(`${LIST}/${id}?saved=error`);
  }
  revalidatePath(LIST);
  // Admin cấp voucher thủ công ("Đã có mã") mà thiệp chưa được gửi → gửi tự động như khi xác nhận thanh toán.
  if (status === "issued") {
    const g = await getGift(id);
    if (g?.voucher_code && !g.email_sent_at && !g.zalo_sent_at && (g.recipient_email || g.recipient_zalo)) {
      const n = await notifyGiftCard(id, { auto: true });
      revalidatePath(`${LIST}/${id}`);
      redirect(`${LIST}/${id}?saved=mail_${n.ok ? "sent" : n.email === "failed" || n.zalo === "failed" ? "failed" : n.email === "not_configured" || n.zalo === "not_configured" ? "notconfigured" : "nochannel"}`);
    }
  }
  redirect(`${LIST}/${id}?saved=1`);
}

export async function deleteGiftAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) redirect(`${LIST}?saved=error`);
  const { error } = await db().rpc("admin_gift_delete", { p_token: (await getSessionToken()) ?? "", p_id: id });
  if (error) {
    console.error("admin_gift_delete:", error.message);
    redirect(`${LIST}?saved=error`);
  }
  revalidatePath(LIST);
  redirect(`${LIST}?saved=deleted`);
}

/** Gửi (lại) thiệp cho người nhận qua các kênh đã cấu hình. */
export async function sendGiftNotificationAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) redirect(`${LIST}?saved=error`);
  const n = await notifyGiftCard(id, { auto: false });
  revalidatePath(LIST);
  const flag = n.reason === "no_voucher" ? "nocode" : n.ok ? "sent" : n.email === "failed" || n.zalo === "failed" ? "failed" : n.email === "not_configured" || n.zalo === "not_configured" ? "notconfigured" : "nochannel";
  redirect(`${LIST}/${id}?saved=mail_${flag}`);
}
