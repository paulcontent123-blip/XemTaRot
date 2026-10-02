import "server-only";
import { getSessionToken } from "@/lib/auth";
import { isPaymentState, type PaymentKind, type PaymentState, type PaymentStatus } from "@/lib/payment";
import { db } from "@/lib/supabase/server";

export type MyPlan = { plan_slug: string; expires_at: string | null };
export type MyPayment = { id: string; code: string; title: string; amount: number; status: PaymentStatus; confirmed: boolean; reject_reason: string | null; created_at: string; paid_at: string | null };

/** Gói đang dùng + hạn của người đang đăng nhập (gói trả phí hết hạn thì trả về gói mặc định). */
export async function getMyPlan(): Promise<MyPlan | null> {
  const { data, error } = await db().rpc("app_my_plan", { p_token: (await getSessionToken()) ?? "" });
  if (error) throw new Error(`Không đọc được gói đang dùng: ${error.message}`);
  return data as unknown as MyPlan | null;
}

export async function getMyPayments(): Promise<MyPayment[]> {
  const { data, error } = await db().rpc("app_my_payments", { p_token: (await getSessionToken()) ?? "" });
  if (error) throw new Error(`Không đọc được giao dịch: ${error.message}`);
  return data as unknown as MyPayment[];
}

export type Payment = {
  id: string;
  code: string;
  kind: PaymentKind;
  title: string;
  payer_name: string | null;
  payer_phone: string | null;
  amount: number;
  method: string;
  status: PaymentStatus;
  confirmed: boolean;
  reject_reason: string | null;
  refund_note?: string | null;
  created_at: string;
  paid_at: string | null;
};

export type PaymentList = {
  total: number;
  counts: Record<"all" | PaymentState, number>;
  stats: { revenue: number; pending_amount: number; plan_paid: number; service_paid: number };
  rows: Payment[];
};

export async function listPayments(opts: { q: string; status: string; page: number; pageSize: number }): Promise<PaymentList> {
  const { data, error } = await db().rpc("admin_payment_list", {
    p_token: (await getSessionToken()) ?? "",
    p_q: opts.q || (null as unknown as string),
    p_status: isPaymentState(opts.status) ? opts.status : (null as unknown as string),
    p_limit: opts.pageSize,
    p_offset: (opts.page - 1) * opts.pageSize,
  });
  if (error) throw new Error(`Không đọc được danh sách thanh toán: ${error.message}`);
  return data as unknown as PaymentList;
}

export type PaymentAccount = { id: string; bank_code: string; bank_name: string; account_no: string; account_name: string; is_active: boolean };

export async function listPaymentAccounts(): Promise<PaymentAccount[]> {
  const { data, error } = await db().rpc("admin_payment_account_list", { p_token: (await getSessionToken()) ?? "" });
  if (error) throw new Error(`Không đọc được tài khoản nhận tiền: ${error.message}`);
  return data as unknown as PaymentAccount[];
}

export type MomoWalletRow = { id: string; phone: string; owner_name: string; qr_url: string | null; note: string | null; is_active: boolean };

export async function listMomoWallets(): Promise<MomoWalletRow[]> {
  const { data, error } = await db().rpc("admin_momo_wallet_list", { p_token: (await getSessionToken()) ?? "" });
  if (error) throw new Error(`Không đọc được ví MoMo: ${error.message}`);
  return data as unknown as MomoWalletRow[];
}

export type MyPlans = {
  /** Gói trả phí đang chạy (null = đang dùng gói miễn phí). expires_at null = không giới hạn (quản trị cấp). */
  active: { id: string; plan_slug: string; name: string; expires_at: string | null } | null;
  /** Gói đã mua nhưng chưa dùng (kho gói); days = số ngày dùng được. */
  stored: { id: string; plan_slug: string; name: string; days: number; created_at: string }[];
};

export async function getMyPlans(): Promise<MyPlans> {
  const { data, error } = await db().rpc("app_my_plans", { p_token: (await getSessionToken()) ?? "" });
  if (error) throw new Error(`Không đọc được kho gói: ${error.message}`);
  return (data as unknown as MyPlans | null) ?? { active: null, stored: [] };
}
