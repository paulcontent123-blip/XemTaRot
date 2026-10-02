"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { getSessionToken } from "@/lib/auth";
import type { BankAccount, MomoWallet, PaymentStatus } from "@/lib/payment";
import { notifyPaymentClaimed } from "@/lib/notify/transactional";
import { db } from "@/lib/supabase/server";

const schema = z.object({ kind: z.enum(["plan", "booking", "gift"]), ref: z.string().min(1).max(64), method: z.enum(["vietqr", "momo"]).default("vietqr") });

export type PaymentOrder = { id: string; code: string; amount: number; title: string; status: PaymentStatus; method?: "vietqr" | "momo"; confirmed: boolean; reject_reason?: string | null; account: BankAccount | null; wallet?: MomoWallet | null };
export type PaymentResult = { ok: true; order: PaymentOrder } | { ok: false; error: string; needLogin?: boolean };

const ERRORS: Record<string, string> = {
  no_account: "Hệ thống thanh toán đang được cập nhật. Vui lòng nhắn Zalo để được hướng dẫn thanh toán.",
  paid: "Đơn này đã được thanh toán.",
  method: "Phương thức thanh toán này chưa được hỗ trợ.",
  invalid: "Đơn không hợp lệ hoặc đã bị hủy. Vui lòng tải lại trang và thử lại.",
};

/** Phương thức thanh toán đang bật: MoMo bật khi admin đã bật một ví MoMo nhận tiền. VietQR luôn có khi admin đã bật một tài khoản nhận tiền. */
export async function getPaymentMethodsAction(): Promise<{ momo: boolean }> {
  const { data } = await db().rpc("app_momo_available");
  return { momo: data === true };
}

/** Tạo đơn (hoặc lấy lại đơn đang chờ). VietQR → thông tin chuyển khoản; MoMo → ví MoMo nhận tiền (QR + số điện thoại). Cả hai đều do admin đối soát. */
export async function createPaymentAction(input: unknown): Promise<PaymentResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: ERRORS.invalid };
  const { data, error } = await db().rpc("app_create_payment", {
    p_token: (await getSessionToken()) ?? "",
    p_kind: parsed.data.kind,
    p_ref: parsed.data.ref,
    p_method: parsed.data.method,
  });
  if (error) {
    console.error("app_create_payment:", error.message);
    return { ok: false, error: "Không tạo được đơn thanh toán, vui lòng thử lại sau." };
  }
  const res = data as unknown as PaymentOrder | { error: string };
  if ("error" in res) {
    return res.error === "login"
      ? { ok: false, error: "Vui lòng đăng nhập để đăng ký gói.", needLogin: true }
      : { ok: false, error: ERRORS[res.error] ?? ERRORS.invalid };
  }
  return { ok: true, order: res };
}

const CODE = /^XT[A-Z0-9]{6}$/;

/** Xem lại một đơn theo mã (trang thanh toán, danh sách đơn chưa thanh toán của khách). */
export async function getPaymentOrder(code: string): Promise<PaymentOrder | null> {
  if (!CODE.test(code)) return null;
  const { data, error } = await db().rpc("app_payment_view", { p_code: code });
  if (error) {
    console.error("app_payment_view:", error.message);
    return null;
  }
  return (data as unknown as PaymentOrder | null) ?? null;
}

/** Các đơn còn chờ trong danh sách mã (lưu ở trình duyệt của khách) — để nhắc khách quay lại thanh toán. */
export async function listPendingOrdersAction(codes: unknown): Promise<PaymentOrder[]> {
  const list = z.array(z.string()).max(10).safeParse(codes);
  if (!list.success) return [];
  const orders = await Promise.all(list.data.map(getPaymentOrder));
  return orders.filter((o): o is PaymentOrder => o !== null && o.status === "pending");
}

/** Khách bấm "Đã thanh toán" (confirmed = true) hoặc hoàn tác. Chỉ đổi được khi đơn còn chờ admin. */
export async function markPaymentAction(code: string, confirmed: boolean): Promise<{ ok: true; confirmed: boolean } | { ok: false; error: string }> {
  if (!CODE.test(code)) return { ok: false, error: "Mã đơn không hợp lệ." };
  const { data, error } = await db().rpc("app_payment_mark", { p_code: code, p_confirmed: confirmed });
  if (error) {
    console.error("app_payment_mark:", error.message);
    return { ok: false, error: "Không cập nhật được, vui lòng thử lại." };
  }
  const res = data as unknown as { ok?: boolean; confirmed?: boolean; error?: string };
  if (!res.ok) return { ok: false, error: "Đơn này đã được xử lý, vui lòng tải lại trang." };
  if (confirmed && res.confirmed) after(() => notifyPaymentClaimed(code)); // nhắc admin đối soát
  return { ok: true, confirmed: !!res.confirmed };
}

const ACTIVATE_ERRORS: Record<string, string> = {
  login: "Vui lòng đăng nhập lại.",
  not_found: "Không tìm thấy gói này trong kho (có thể đã được dùng). Vui lòng tải lại trang.",
  locked: "Gói đang chạy do quản trị cấp và không giới hạn thời gian nên chưa chuyển được. Vui lòng liên hệ hỗ trợ.",
};

/** Chọn dùng một gói trong kho. Gói đang chạy (nếu có) được tạm dừng và giữ lại phần thời gian còn lại. */
export async function activatePlanAction(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: ACTIVATE_ERRORS.not_found };
  const { data, error } = await db().rpc("app_activate_plan", { p_token: (await getSessionToken()) ?? "", p_id: id });
  if (error) {
    console.error("app_activate_plan:", error.message);
    return { ok: false, error: "Không đổi được gói, vui lòng thử lại sau." };
  }
  const res = data as unknown as { ok?: boolean; error?: string };
  if (!res.ok) return { ok: false, error: ACTIVATE_ERRORS[res.error ?? ""] ?? ACTIVATE_ERRORS.not_found };
  revalidatePath("/tai-khoan/goi");
  revalidatePath("/tai-khoan");
  revalidatePath("/ai-tarot");
  return { ok: true };
}
