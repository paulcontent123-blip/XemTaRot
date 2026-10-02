"use server";

import { after } from "next/server";
import { z } from "zod";
import { rateLimit, RATE_LIMITED_MESSAGE } from "@/lib/rate-limit";
import { notifyNewLead } from "@/lib/notify/transactional";
import { db } from "@/lib/supabase/server";

export type LeadState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
  /** Giá trị đã nhập — React reset form sau mỗi lần submit nên trả lại để điền lại khi lỗi. */
  values?: Record<string, string>;
};

const contactSchema = z.object({
  name: z.string().trim().min(2, "Vui lòng nhập họ tên").max(100),
  phone: z
    .string()
    .trim()
    .regex(/^(\+?84|0)\d{9,10}$/, "Số điện thoại không hợp lệ"),
  email: z.union([z.literal(""), z.email("Email không hợp lệ")]),
  message: z.string().trim().max(2000).optional(),
});

export async function submitContactAction(_prev: LeadState, formData: FormData): Promise<LeadState> {
  // Honeypot: người thật không thấy ô này nên sẽ để trống.
  if (formData.get("website")) return { status: "success", message: "Đã gửi!" };

  if (!(await rateLimit("contact", 5, 3600))) return { status: "error", message: RATE_LIMITED_MESSAGE };
  const values = Object.fromEntries(["name", "phone", "email", "message"].map((k) => [k, String(formData.get(k) ?? "")]));
  const parsed = contactSchema.safeParse({ ...values, phone: values.phone.replace(/[\s.-]/g, "") });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { status: "error", message: "Vui lòng kiểm tra lại thông tin.", fieldErrors, values };
  }

  const { error } = await db().from("leads").insert({ type: "contact", payload: parsed.data });
  if (error) {
    console.error(error);
    return { status: "error", message: "Gửi không thành công, vui lòng thử lại sau.", values };
  }
  const payload = parsed.data;
  after(() => notifyNewLead("contact", payload));
  return { status: "success", message: "Đã gửi! Chúng tôi sẽ liên hệ với bạn sớm." };
}
