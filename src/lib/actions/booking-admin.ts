"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { getSessionToken, requireAdmin } from "@/lib/auth";
import { getBooking, isBookingStatus } from "@/lib/data/admin-bookings";
import { notifyBookingStatus } from "@/lib/notify/transactional";
import { db } from "@/lib/supabase/server";

const LIST = "/admin/bookings";
const UUID = /^[0-9a-f-]{36}$/i;

function refresh() {
  revalidatePath(LIST);
  revalidatePath("/dat-lich"); // khung giờ được mở/khóa lại khi hủy / khôi phục lịch
}

export async function updateBookingAction(formData: FormData) {
  await requireAdmin(); // Server Action là endpoint công khai: luôn kiểm tra quyền ở đây.
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  const note = String(formData.get("note") ?? "").slice(0, 2000);
  if (!UUID.test(id) || !isBookingStatus(status)) redirect(`${LIST}?saved=error`);

  const before = await getBooking(id);
  const { data, error } = await db().rpc("admin_booking_update", { p_token: (await getSessionToken()) ?? "", p_id: id, p_status: status, p_note: note });
  const res = data as unknown as { ok?: boolean; error?: string } | null;
  if (error || !res?.ok) {
    if (error) console.error("admin_booking_update:", error.message);
    redirect(`${LIST}/${id}?saved=${res?.error === "slot_taken" ? "slot_taken" : "error"}`);
  }
  refresh();
  // Chuyển sang «Đã xác nhận» / «Đã hủy» → báo khách qua email (admin có thể bỏ chọn).
  if (formData.get("notify") === "on" && before && before.status !== status && (status === "confirmed" || status === "cancelled")) {
    after(() => notifyBookingStatus(id, status));
  }
  redirect(`${LIST}/${id}?saved=1`);
}

export async function deleteBookingAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) redirect(`${LIST}?saved=error`);
  const { error } = await db().rpc("admin_booking_delete", { p_token: (await getSessionToken()) ?? "", p_id: id });
  if (error) {
    console.error("admin_booking_delete:", error.message);
    redirect(`${LIST}?saved=error`);
  }
  refresh();
  redirect(`${LIST}?saved=deleted`);
}
