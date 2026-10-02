import "server-only";
import { sendEmail, type EmailResult } from "./email";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Email mã OTP xác thực đăng ký (mã 6 số, hiệu lực 10 phút). */
export function sendRegisterOtpEmail(to: string, name: string | null, code: string): Promise<EmailResult> {
  const hello = name?.trim() || "bạn";
  const text = [
    `Chào ${hello},`,
    "",
    `Mã xác thực đăng ký tài khoản XemTarot của bạn là: ${code}`,
    "Mã có hiệu lực trong 10 phút. Không chia sẻ mã này cho bất kỳ ai.",
    "",
    "Nếu bạn không đăng ký, hãy bỏ qua email này.",
    "— XemTarot.com.vn",
  ].join("\n");

  const html = `<!doctype html>
<html lang="vi"><body style="margin:0;padding:0;background:#f6efe9;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#2b1f14;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6efe9;padding:28px 12px;"><tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #ecd9c8;">
    <tr><td style="background:#1a1208;padding:20px 28px;text-align:center;">
      <div style="font-family:Georgia,'Times New Roman',serif;font-size:20px;font-weight:700;color:#ffffff;">🔮 Xem<span style="color:#e8990a;">Tarot</span>.com.vn</div>
    </td></tr>
    <tr><td style="padding:28px 28px 8px;font-size:15px;line-height:1.75;color:#4a3728;text-align:center;">
      <p style="margin:0 0 6px;">Chào <strong>${esc(hello)}</strong>,</p>
      <p style="margin:0 0 16px;">Đây là mã xác thực đăng ký tài khoản của bạn:</p>
      <div style="display:inline-block;padding:14px 32px;border:2px dashed #d4560a;border-radius:14px;background:#fff4ec;font-family:'Courier New',monospace;font-size:34px;font-weight:700;letter-spacing:.3em;color:#d4560a;">${esc(code)}</div>
      <p style="margin:18px 0 0;font-size:13px;color:#7a6454;">Mã có hiệu lực trong <strong>10 phút</strong>. Không chia sẻ mã này cho bất kỳ ai.</p>
    </td></tr>
    <tr><td style="padding:14px 28px 24px;font-size:12px;line-height:1.7;color:#a08c7c;text-align:center;">Nếu bạn không đăng ký tài khoản, hãy bỏ qua email này.</td></tr>
  </table>
</td></tr></table>
</body></html>`;

  return sendEmail({ to, subject: `${code} là mã xác thực XemTarot của bạn`, html, text });
}
