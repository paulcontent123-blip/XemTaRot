import { SITE } from "@/lib/site";

export const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const vnd = (n: number) => `${new Intl.NumberFormat("vi-VN").format(n)}đ`;
export const viDate = (ymd: string) => ymd.split("-").reverse().join("/");
export const viDateTime = (iso: string) =>
  new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
export const url = (path: string) => `${SITE.url}${path}`;

export type Mail = { subject: string; html: string; text: string };

/** Một dòng "nhãn: giá trị" trong bảng chi tiết của email. */
export type MailRow = [label: string, value: string];

type Opts = {
  subject: string;
  /** Tiêu đề lớn trong thân email. */
  heading: string;
  /** Các đoạn văn (văn bản thuần; tự escape). */
  paragraphs: string[];
  rows?: MailRow[];
  cta?: { label: string; href: string };
  /** Dòng chú thích nhỏ cuối email. */
  footnote?: string;
};

/** Khung email dùng chung (cùng phong cách email OTP / thiệp quà): vừa HTML vừa bản văn bản thuần. */
export function mail(o: Opts): Mail {
  const rows = o.rows ?? [];
  const text = [
    o.heading,
    "",
    ...o.paragraphs.flatMap((p) => [p, ""]),
    ...rows.map(([k, v]) => `${k}: ${v}`),
    ...(rows.length ? [""] : []),
    ...(o.cta ? [`${o.cta.label}: ${o.cta.href}`, ""] : []),
    ...(o.footnote ? [o.footnote, ""] : []),
    `— ${SITE.name}.com.vn`,
  ].join("\n");

  const html = `<!doctype html>
<html lang="vi"><body style="margin:0;padding:0;background:#f6efe9;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#2b1f14;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6efe9;padding:28px 12px;"><tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #ecd9c8;">
    <tr><td style="background:#1a1208;padding:20px 28px;text-align:center;">
      <div style="font-family:Georgia,'Times New Roman',serif;font-size:20px;font-weight:700;color:#ffffff;">🔮 Xem<span style="color:#e8990a;">Tarot</span>.com.vn</div>
    </td></tr>
    <tr><td style="padding:28px 28px 8px;font-size:15px;line-height:1.75;color:#4a3728;">
      <h1 style="margin:0 0 14px;font-family:Georgia,'Times New Roman',serif;font-size:21px;line-height:1.35;color:#2b1f14;">${esc(o.heading)}</h1>
      ${o.paragraphs.map((p) => `<p style="margin:0 0 12px;">${esc(p)}</p>`).join("\n      ")}
      ${
        rows.length
          ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 14px;border:1px solid #ecd9c8;border-radius:12px;background:#fff9f4;">${rows
              .map(
                ([k, v]) =>
                  `<tr><td style="padding:8px 14px;font-size:12px;color:#7a6454;white-space:nowrap;vertical-align:top;">${esc(k)}</td><td style="padding:8px 14px;font-size:14px;color:#2b1f14;font-weight:600;">${esc(v)}</td></tr>`,
              )
              .join("")}</table>`
          : ""
      }
      ${o.cta ? `<p style="margin:18px 0 8px;text-align:center;"><a href="${esc(o.cta.href)}" style="display:inline-block;padding:12px 26px;border-radius:999px;background:#d4560a;color:#ffffff;font-weight:700;font-size:14px;text-decoration:none;">${esc(o.cta.label)}</a></p>` : ""}
    </td></tr>
    <tr><td style="padding:14px 28px 24px;font-size:12px;line-height:1.7;color:#a08c7c;text-align:center;">${esc(o.footnote ?? "Email tự động từ XemTarot.com.vn.")}</td></tr>
  </table>
</td></tr></table>
</body></html>`;

  return { subject: o.subject, html, text };
}
