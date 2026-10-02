import "server-only";
import { getSessionToken } from "@/lib/auth";
import type { Lead } from "@/lib/data/admin-leads";
import { db } from "@/lib/supabase/server";

export const PARTNER_TYPES = {
  reader: { label: "Ứng tuyển Reader", icon: "🧑‍🎤", main: "Hồ sơ" },
  b2b: { label: "Sự kiện B2B", icon: "🏢", main: "Sự kiện" },
  affiliate: { label: "Cộng tác viên", icon: "📢", main: "Kênh" },
  banner: { label: "Đặt banner", icon: "📣", main: "Nhu cầu" },
  academy: { label: "Khóa học", icon: "🎓", main: "Khóa học" },
} as const;
export type PartnerType = keyof typeof PARTNER_TYPES;
export const isPartnerType = (v: unknown): v is PartnerType => typeof v === "string" && v in PARTNER_TYPES;

/** Trạng thái theo quy trình từng loại (khớp hàm _partner_statuses trong database). */
export const PARTNER_STATUS_FLOW: Record<PartnerType, string[]> = {
  reader: ["new", "interview", "passed", "failed", "spam"],
  b2b: ["new", "quoted", "won", "lost", "spam"],
  banner: ["new", "quoted", "won", "lost", "spam"],
  affiliate: ["new", "approved", "rejected", "spam"],
  academy: ["new", "contacted", "enrolled", "cancelled", "spam"],
};

export const PARTNER_STATUS: Record<string, { label: string; cls: string }> = {
  new: { label: "Mới", cls: "sp-new" },
  interview: { label: "Đã hẹn phỏng vấn", cls: "sp-wait" },
  passed: { label: "Đạt", cls: "sp-done" },
  failed: { label: "Không đạt", cls: "sp-miss" },
  quoted: { label: "Đã báo giá", cls: "sp-wait" },
  won: { label: "Đã chốt", cls: "sp-done" },
  lost: { label: "Không chốt", cls: "sp-miss" },
  approved: { label: "Đã duyệt", cls: "sp-done" },
  rejected: { label: "Từ chối", cls: "sp-miss" },
  contacted: { label: "Đã liên hệ", cls: "sp-wait" },
  enrolled: { label: "Đã ghi danh", cls: "sp-done" },
  cancelled: { label: "Đã hủy", cls: "sp-miss" },
  spam: { label: "Spam", cls: "sp-miss" },
  done: { label: "Hoàn tất", cls: "sp-done" },
};

export type PartnerList = {
  total: number;
  all: number;
  counts: Record<string, number>;
  new_by_type: Partial<Record<PartnerType, number>>;
  rows: Lead[];
};

export async function listPartnerRequests(opts: { type: PartnerType; q: string; status: string; page: number; pageSize: number }): Promise<PartnerList> {
  const { data, error } = await db().rpc("admin_partner_list", {
    p_token: (await getSessionToken()) ?? "",
    p_type: opts.type,
    p_q: opts.q || (null as unknown as string),
    p_status: opts.status || (null as unknown as string),
    p_limit: opts.pageSize,
    p_offset: (opts.page - 1) * opts.pageSize,
  });
  if (error) throw new Error(`Không đọc được đơn hợp tác: ${error.message}`);
  return data as unknown as PartnerList;
}

/** Số đơn mới của cả 5 loại (dùng cho dashboard). */
export async function partnerNewCounts() {
  const list = await listPartnerRequests({ type: "reader", q: "", status: "", page: 1, pageSize: 1 });
  return list.new_by_type;
}

const str = (p: Record<string, unknown>, k: string) => (typeof p[k] === "string" ? (p[k] as string) : "");

/** Thông tin chính của đơn (cột "Chi tiết" ở bảng), tùy loại. */
export function partnerSummary(l: Lead): string {
  const p = l.payload;
  const join = (...parts: string[]) => parts.filter(Boolean).join(" · ");
  switch (l.type as string) {
    case "reader":
      return join(str(p, "Bộ bài sở trường"), str(p, "Thế mạnh chuyên sâu"), str(p, "Số năm kinh nghiệm"));
    case "b2b":
      return join(str(p, "Loại sự kiện"), str(p, "Số Reader cần"), str(p, "message"));
    case "affiliate":
      return str(p, "Link kênh (TikTok/Instagram…)") || str(p, "message");
    case "academy":
      return str(p, "Khóa học") || str(p, "message");
    default:
      return str(p, "message");
  }
}

/** Dữ liệu điền sẵn cho form thêm Reader từ đơn ứng tuyển. */
export function readerPrefill(l: Lead) {
  const p = l.payload;
  const exp = str(p, "Số năm kinh nghiệm");
  return {
    name: str(p, "name"),
    experience: exp,
    specialties: str(p, "Thế mạnh chuyên sâu"),
    energy: [str(p, "Cung hoàng đạo"), str(p, "Bộ bài sở trường")].filter(Boolean).join(" · "),
    tagline: str(p, "message").slice(0, 200),
  };
}
