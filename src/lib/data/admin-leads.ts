import "server-only";
import { getSessionToken } from "@/lib/auth";
import { db } from "@/lib/supabase/server";

/** Lead thường (đơn hợp tác có trang riêng: xem admin-partner.ts). */
export const LEAD_TYPES = { contact: "Liên hệ", booking: "Đặt lịch" } as const;
export const LEAD_STATUSES = { new: "Mới", contacted: "Đã liên hệ", done: "Hoàn tất", spam: "Spam" } as const;
export type LeadType = keyof typeof LEAD_TYPES;
export type LeadStatus = keyof typeof LEAD_STATUSES;

export type Lead = {
  id: string;
  type: LeadType;
  status: LeadStatus;
  payload: Record<string, unknown>;
  note: string | null;
  created_at: string;
  updated_at: string;
};

export type LeadList = {
  total: number;
  counts: Record<"all" | LeadStatus, number>;
  rows: Lead[];
};

export const isLeadStatus = (v: unknown): v is LeadStatus => typeof v === "string" && v in LEAD_STATUSES;
export const isLeadType = (v: unknown): v is LeadType => typeof v === "string" && v in LEAD_TYPES;

/** Đọc lead qua hàm RPC kiểm tra token admin (bảng leads không cho đọc trực tiếp). */
export async function listLeads(opts: { q: string; type: string; status: string; page: number; pageSize: number }): Promise<LeadList> {
  const { data, error } = await db().rpc("admin_lead_list", {
    p_token: (await getSessionToken()) ?? "",
    p_q: opts.q || (null as unknown as string),
    p_type: isLeadType(opts.type) ? opts.type : (null as unknown as string),
    p_status: isLeadStatus(opts.status) ? opts.status : (null as unknown as string),
    p_limit: opts.pageSize,
    p_offset: (opts.page - 1) * opts.pageSize,
  });
  if (error) throw new Error(`Không đọc được danh sách lead: ${error.message}`);
  return data as unknown as LeadList;
}

export async function getLead(id: string): Promise<Lead | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await db().rpc("admin_lead_get", { p_token: (await getSessionToken()) ?? "", p_id: id });
  if (error) throw new Error(`Không đọc được lead: ${error.message}`);
  return (data as unknown as Lead | null) ?? null;
}

/** Trường thường gặp của form liên hệ; lead loại khác hiển thị mọi trường trong payload. */
export function leadSummary(l: Lead) {
  const p = l.payload;
  const s = (k: string) => (typeof p[k] === "string" ? (p[k] as string) : "");
  return { name: s("name"), phone: s("phone"), email: s("email"), message: s("message") };
}
