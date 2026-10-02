"use server";

import { after } from "next/server";
import { z } from "zod";
import { rateLimit, RATE_LIMITED_MESSAGE } from "@/lib/rate-limit";
import { notifyNewLead } from "@/lib/notify/transactional";
import { db } from "@/lib/supabase/server";

export type PartnerKind = "reader" | "b2b" | "affiliate" | "banner" | "academy";

export type PartnerFormState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
  /** Giá trị đã nhập, trả lại để điền lại khi lỗi (React reset form sau mỗi lần submit). */
  values?: Record<string, string>;
};

const text = (max: number) => z.string().trim().max(max);
const required = (msg: string, max = 120) => z.string().trim().min(2, msg).max(max);
const zalo = z
  .string()
  .transform((s) => s.replace(/[\s.\-()]/g, ""))
  .pipe(z.string().regex(/^(\+?84|0)\d{9,10}$/, "Số Zalo / điện thoại không hợp lệ"));
const email = z.union([z.literal(""), z.email("Email không hợp lệ").max(254)]);
const url = z.union([z.literal(""), z.url("Link không hợp lệ (bắt đầu bằng https://)").max(300)]);

type FormDef = { schema: z.ZodObject<z.ZodRawShape>; toPayload: (d: Record<string, string>) => Record<string, string>; ok: string };

/**
 * Mỗi form → lead (bảng leads). Khóa payload đặt tên tiếng Việt dễ đọc vì trang chi tiết lead ở admin hiển thị đúng các khóa này;
 * name / phone / message là các khóa chuẩn của trang admin (họ tên, Zalo, nội dung).
 */
const FORMS: Record<PartnerKind, FormDef> = {
  reader: {
    schema: z.object({
      stage_name: required("Vui lòng nhập tên nghệ danh", 60),
      zodiac: text(40),
      experience: text(40),
      deck: text(120),
      strengths: text(200),
      social: url,
      zalo,
      email,
      bio: text(1500),
    }),
    toPayload: (d) => ({
      name: d.stage_name,
      phone: d.zalo,
      Email: d.email,
      message: d.bio,
      "Cung hoàng đạo": d.zodiac,
      "Số năm kinh nghiệm": d.experience,
      "Bộ bài sở trường": d.deck,
      "Thế mạnh chuyên sâu": d.strengths,
      "Trang cá nhân / TikTok": d.social,
    }),
    ok: "Đã gửi! Chúng tôi sẽ gửi lịch hẹn phỏng vấn năng lượng trong 24 giờ.",
  },
  b2b: {
    schema: z.object({ company: required("Vui lòng nhập tên doanh nghiệp / nhãn hàng", 120), zalo, email, readers: text(20), event_type: text(60), event_info: text(300) }),
    toPayload: (d) => ({ name: d.company, phone: d.zalo, Email: d.email, message: d.event_info, "Số Reader cần": d.readers, "Loại sự kiện": d.event_type }),
    ok: "Đã gửi! Chúng tôi báo giá trong 2 giờ làm việc.",
  },
  affiliate: {
    schema: z.object({ name: required("Vui lòng nhập họ tên / nghệ danh", 60), zalo, email, channel: url, note: text(1000) }),
    toPayload: (d) => ({ name: d.name, phone: d.zalo, Email: d.email, message: d.note, "Link kênh (TikTok/Instagram…)": d.channel }),
    ok: "Đã gửi! Chúng tôi sẽ liên hệ Zalo hướng dẫn nhận link affiliate riêng.",
  },
  banner: {
    schema: z.object({ company: required("Vui lòng nhập tên doanh nghiệp / nhãn hàng", 120), zalo, email, message: text(1000) }),
    toPayload: (d) => ({ name: d.company, phone: d.zalo, Email: d.email, message: d.message }),
    ok: "Đã gửi! Chúng tôi sẽ gửi bảng giá và các vị trí banner còn trống.",
  },
  academy: {
    schema: z.object({ name: required("Vui lòng nhập họ tên", 100), zalo, email, course: text(80), message: text(1000) }),
    toPayload: (d) => ({ name: d.name, phone: d.zalo, Email: d.email, message: d.message, "Khóa học": d.course }),
    ok: "Đã nhận đăng ký! Academy sẽ liên hệ Zalo hướng dẫn tham gia khóa học.",
  },
};

/** Gửi một form của trang Hợp tác (lưu thành lead, admin xem ở mục Lead). Dùng với useActionState + bind(kind). */
export async function submitPartnershipAction(kind: PartnerKind, _prev: PartnerFormState, formData: FormData): Promise<PartnerFormState> {
  const form = FORMS[kind];
  if (!form) return { status: "error", message: "Yêu cầu không hợp lệ." };
  // Honeypot: người thật không thấy ô này nên sẽ để trống.
  if (formData.get("website")) return { status: "success", message: form.ok };

  if (!(await rateLimit("partner", 5, 3600))) return { status: "error", message: RATE_LIMITED_MESSAGE };
  const values: Record<string, string> = {};
  for (const key of Object.keys(form.schema.shape)) values[key] = String(formData.get(key) ?? "");
  const parsed = form.schema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { status: "error", message: "Vui lòng kiểm tra lại thông tin.", fieldErrors, values };
  }

  const payload = form.toPayload(parsed.data as Record<string, string>);
  // Bỏ trường trống cho gọn trang chi tiết lead.
  for (const k of Object.keys(payload)) if (!payload[k]) delete payload[k];
  const { error } = await db().from("leads").insert({ type: kind, payload });
  if (error) {
    console.error("submitPartnershipAction:", error.message);
    return { status: "error", message: "Gửi không thành công, vui lòng thử lại sau.", values };
  }
  after(() => notifyNewLead(kind, payload));
  return { status: "success", message: form.ok };
}

/** Ghi một click vào link affiliate của Reader (xemtarot.com.vn/<slug>). true nếu Reader tồn tại. */
export async function trackAffiliateClick(slug: string): Promise<boolean> {
  const { data, error } = await db().rpc("app_affiliate_click", { p_slug: slug });
  if (error) {
    console.error("app_affiliate_click:", error.message);
    return false;
  }
  return data === true;
}
