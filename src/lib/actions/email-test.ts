"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { sendEmail } from "@/lib/notify/email";

const PAGE = "/admin/cai-dat";

/** Gửi một email thử để kiểm tra cấu hình Resend (khóa API, domain đã xác minh). Chỉ admin; người nhận là địa chỉ admin nhập. */
export async function sendTestEmailAction(formData: FormData) {
  const session = await requireAdmin();
  const to = String(formData.get("to") ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to) || to.length > 254) redirect(`${PAGE}?saved=testmail_invalid`);

  const res = await sendEmail({
    to,
    subject: "Email thử từ XemTarot ✅",
    text: `Xin chào ${session.displayName ?? session.email},\n\nĐây là email thử từ trang Cài đặt của XemTarot.com.vn. Nếu bạn đọc được thư này, cấu hình gửi email (Resend) đã hoạt động.`,
    html: `<p style="font-family:Arial,sans-serif;font-size:15px;line-height:1.7">Xin chào <strong>${(session.displayName ?? session.email).replace(/[<>&"]/g, "")}</strong>,</p><p style="font-family:Arial,sans-serif;font-size:15px;line-height:1.7">Đây là email thử từ trang <em>Cài đặt</em> của XemTarot.com.vn. Nếu bạn đọc được thư này, cấu hình gửi email (Resend) đã hoạt động ✅</p>`,
  });
  if (res.ok) redirect(`${PAGE}?saved=testmail_ok`);
  redirect(`${PAGE}?saved=testmail_fail&err=${encodeURIComponent(res.error.slice(0, 200))}`);
}
