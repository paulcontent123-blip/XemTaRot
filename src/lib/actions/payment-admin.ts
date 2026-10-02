"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { getSessionToken, requireAdmin } from "@/lib/auth";
import { notifyGiftCard } from "@/lib/notify/gift";
import { notifyPaymentPaid, notifyPaymentRefunded } from "@/lib/notify/transactional";
import { BANKS } from "@/lib/payment";
import { db } from "@/lib/supabase/server";

const LIST = "/admin/thanh-toan";
const ACCOUNTS = "/admin/tai-khoan-ngan-hang";
const UUID = /^[0-9a-f-]{36}$/i;

/** Đối soát đơn: đã nhận tiền (kích hoạt gói / xác nhận lịch) hoặc hủy. */
export async function setPaymentStatusAction(formData: FormData) {
  await requireAdmin(); // Server Action là endpoint công khai: luôn kiểm tra quyền ở đây.
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  const rawBack = String(formData.get("back") ?? "");
  const back = rawBack === LIST || rawBack.startsWith(`${LIST}?`) ? rawBack.replace(/[?&](saved|code|mail)=[^&]*/g, "") : LIST;
  const sep = back.includes("?") ? "&" : "?";
  if (!UUID.test(id) || (status !== "paid" && status !== "cancelled")) redirect(`${back}${sep}saved=error`);

  const { data, error } = await db().rpc("admin_payment_set_status", { p_token: (await getSessionToken()) ?? "", p_id: id, p_status: status, p_note: "" });
  const res = data as unknown as { ok?: boolean; error?: string; kind?: string; target_id?: string; payment_id?: string } | null;
  if (error || !res?.ok) {
    if (error) console.error("admin_payment_set_status:", error.message);
    redirect(`${back}${sep}saved=${res?.error === "state" || res?.error === "unconfirmed" ? res.error : "error"}`);
  }
  revalidatePath(LIST);
  revalidatePath("/admin/bookings");
  revalidatePath("/tai-khoan/goi");
  const paymentId = res.payment_id;
  if (status === "paid" && paymentId) after(() => notifyPaymentPaid(paymentId)); // email xác nhận cho khách (gói / lịch / quà)
  const code = String(formData.get("code") ?? "").replace(/[^A-Z0-9]/gi, "").slice(0, 12);
  // Quà tặng vừa được xác nhận thanh toán → voucher đã phát hành → tự gửi thiệp cho người nhận (email; Zalo khi đã kích hoạt).
  let mail = "";
  if (status === "paid" && res.kind === "gift" && res.target_id) {
    const n = await notifyGiftCard(res.target_id, { auto: true });
    mail = `&mail=${n.ok ? "sent" : n.email === "failed" || n.zalo === "failed" ? "failed" : n.email === "not_configured" || n.zalo === "not_configured" ? "notconfigured" : "nochannel"}`;
    revalidatePath("/admin/gifts");
  }
  redirect(`${back}${sep}saved=${status}${status === "paid" ? `&code=${code}${mail}` : ""}`);
}

export async function saveAccountAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const bank = BANKS.find((b) => b.code === String(formData.get("bank_code") ?? ""));
  if ((id && !UUID.test(id)) || !bank) redirect(`${ACCOUNTS}?saved=invalid`);

  const { data, error } = await db().rpc("admin_payment_account_save", {
    p_token: (await getSessionToken()) ?? "",
    p_id: (id || null) as unknown as string,
    p_bank_code: bank.code,
    p_bank_name: bank.name,
    p_account_no: String(formData.get("account_no") ?? ""),
    p_account_name: String(formData.get("account_name") ?? ""),
  });
  const res = data as unknown as { ok?: boolean; error?: string } | null;
  if (error) {
    console.error("admin_payment_account_save:", error.message);
    redirect(`${ACCOUNTS}?saved=error`);
  }
  if (!res?.ok) redirect(`${ACCOUNTS}?saved=invalid`);
  revalidatePath(ACCOUNTS);
  redirect(`${ACCOUNTS}?saved=${id ? "updated" : "added"}`);
}

export async function activateAccountAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) redirect(`${ACCOUNTS}?saved=error`);
  const { error } = await db().rpc("admin_payment_account_activate", { p_token: (await getSessionToken()) ?? "", p_id: id });
  if (error) {
    console.error("admin_payment_account_activate:", error.message);
    redirect(`${ACCOUNTS}?saved=error`);
  }
  revalidatePath(ACCOUNTS);
  redirect(`${ACCOUNTS}?saved=activated`);
}

export async function deleteAccountAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) redirect(`${ACCOUNTS}?saved=error`);
  const { error } = await db().rpc("admin_payment_account_delete", { p_token: (await getSessionToken()) ?? "", p_id: id });
  if (error) {
    console.error("admin_payment_account_delete:", error.message);
    redirect(`${ACCOUNTS}?saved=error`);
  }
  revalidatePath(ACCOUNTS);
  redirect(`${ACCOUNTS}?saved=deleted`);
}

/** Từ chối xác nhận đơn khách đã báo thanh toán (vd. chuyển chưa đủ tiền): đơn quay về "Chưa thanh toán" và khách thấy lý do. */
export async function rejectPaymentAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 300);
  const rawBack = String(formData.get("back") ?? "");
  const back = rawBack === LIST || rawBack.startsWith(`${LIST}?`) ? rawBack.replace(/[?&](saved|code)=[^&]*/g, "") : LIST;
  const sep = back.includes("?") ? "&" : "?";
  if (!UUID.test(id)) redirect(`${back}${sep}saved=error`);
  if (reason.length < 3) redirect(`${back}${sep}saved=reason`);

  const { data, error } = await db().rpc("admin_payment_reject", { p_token: (await getSessionToken()) ?? "", p_id: id, p_reason: reason });
  const res = data as unknown as { ok?: boolean; error?: string } | null;
  if (error || !res?.ok) {
    if (error) console.error("admin_payment_reject:", error.message);
    redirect(`${back}${sep}saved=${res?.error === "state" || res?.error === "unconfirmed" ? res.error : "error"}`);
  }
  revalidatePath(LIST);
  revalidatePath("/tai-khoan/goi");
  const code = String(formData.get("code") ?? "").replace(/[^A-Z0-9]/gi, "").slice(0, 12);
  redirect(`${back}${sep}saved=rejected&code=${code}`);
}

/** Ghi nhận đã hoàn tiền cho đơn đã nhận tiền (admin tự chuyển tiền ngoài hệ thống). Thu hồi gói / hủy lịch / hủy quà và báo khách qua email. */
export async function refundPaymentAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const note = String(formData.get("note") ?? "").trim().slice(0, 500);
  const rawBack = String(formData.get("back") ?? "");
  const back = rawBack === LIST || rawBack.startsWith(`${LIST}?`) ? rawBack.replace(/[?&](saved|code|mail)=[^&]*/g, "") : LIST;
  const sep = back.includes("?") ? "&" : "?";
  if (!UUID.test(id)) redirect(`${back}${sep}saved=error`);
  if (note.length < 3) redirect(`${back}${sep}saved=refundnote`);

  const { data, error } = await db().rpc("admin_payment_refund", { p_token: (await getSessionToken()) ?? "", p_id: id, p_note: note });
  const res = data as unknown as { ok?: boolean; error?: string; payment_id?: string } | null;
  if (error || !res?.ok) {
    if (error) console.error("admin_payment_refund:", error.message);
    redirect(`${back}${sep}saved=${res?.error === "used" ? "refundused" : res?.error === "state" ? "state" : "error"}`);
  }
  revalidatePath(LIST);
  revalidatePath("/admin/bookings");
  revalidatePath("/admin/gifts");
  revalidatePath("/tai-khoan/goi");
  revalidatePath("/dat-lich"); // khung giờ được mở lại
  const paymentId = res.payment_id;
  if (paymentId) after(() => notifyPaymentRefunded(paymentId));
  const code = String(formData.get("code") ?? "").replace(/[^A-Z0-9]/gi, "").slice(0, 12);
  redirect(`${back}${sep}saved=refunded&code=${code}`);
}

const MOMO = "/admin/tai-khoan-ngan-hang?loai=momo";

/** Thêm / sửa ví MoMo nhận tiền. Ảnh QR: ưu tiên ảnh vừa tải lên, nếu không có thì dùng link https dán vào. */
export async function saveMomoWalletAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (id && !UUID.test(id)) redirect(`${MOMO}&saved=error`);
  const qr = String(formData.get("qr_url") ?? "").trim() || String(formData.get("qr_link") ?? "").trim();
  const { data, error } = await db().rpc("admin_momo_wallet_save", {
    p_token: (await getSessionToken()) ?? "",
    p_id: (id || null) as unknown as string,
    p_phone: String(formData.get("phone") ?? ""),
    p_owner: String(formData.get("owner_name") ?? ""),
    p_qr_url: qr,
    p_note: String(formData.get("note") ?? ""),
    p_active: formData.get("is_active") === "on",
  });
  const res = data as unknown as { ok?: boolean; error?: string } | null;
  if (error) {
    console.error("admin_momo_wallet_save:", error.message);
    redirect(`${MOMO}&saved=error`);
  }
  if (!res?.ok) redirect(`${MOMO}&saved=momo_invalid`);
  revalidatePath(ACCOUNTS);
  revalidatePath("/admin/cai-dat");
  redirect(`${MOMO}&saved=${id ? "momo_updated" : "momo_added"}`);
}

export async function activateMomoWalletAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) redirect(`${MOMO}&saved=error`);
  const { error } = await db().rpc("admin_momo_wallet_activate", { p_token: (await getSessionToken()) ?? "", p_id: id });
  if (error) {
    console.error("admin_momo_wallet_activate:", error.message);
    redirect(`${MOMO}&saved=error`);
  }
  revalidatePath(ACCOUNTS);
  revalidatePath("/admin/cai-dat");
  redirect(`${MOMO}&saved=momo_activated`);
}

export async function deactivateMomoWalletAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) redirect(`${MOMO}&saved=error`);
  const { error } = await db().rpc("admin_momo_wallet_deactivate", { p_token: (await getSessionToken()) ?? "", p_id: id });
  if (error) {
    console.error("admin_momo_wallet_deactivate:", error.message);
    redirect(`${MOMO}&saved=error`);
  }
  revalidatePath(ACCOUNTS);
  revalidatePath("/admin/cai-dat");
  redirect(`${MOMO}&saved=momo_deactivated`);
}

export async function deleteMomoWalletAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) redirect(`${MOMO}&saved=error`);
  const { error } = await db().rpc("admin_momo_wallet_delete", { p_token: (await getSessionToken()) ?? "", p_id: id });
  if (error) {
    console.error("admin_momo_wallet_delete:", error.message);
    redirect(`${MOMO}&saved=error`);
  }
  revalidatePath(ACCOUNTS);
  revalidatePath("/admin/cai-dat");
  redirect(`${MOMO}&saved=momo_deleted`);
}
