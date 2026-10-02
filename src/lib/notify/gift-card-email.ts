export type GiftCardMail = {
  code: string;
  cardUrl: string;
  senderName: string;
  recipientName: string | null;
  message: string | null;
  packageName: string;
  planName: string | null;
  sessions: number | null;
  expiresAt: string | null;
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

/** Nội dung email thiệp quà tặng (HTML dùng style inline để hiển thị ổn định trên Gmail/Outlook/Zalo Mail) + bản văn bản thuần. */
export function giftCardEmail(g: GiftCardMail) {
  const to = g.recipientName?.trim() || "bạn";
  const subject = `${g.senderName} gửi tặng bạn một món quà từ XemTarot 🎁`;
  const expiry = g.expiresAt ? fmtDate(g.expiresAt) : null;
  const facts = [
    g.planName ? `Mỗi buổi: ${g.planName}` : null,
    g.sessions ? `Số buổi: ${g.sessions}` : null,
    expiry ? `Hạn dùng đến: ${expiry}` : null,
  ].filter((x): x is string => !!x);

  const text = [
    `Chào ${to},`,
    "",
    `${g.senderName} gửi tặng bạn ${g.packageName} từ XemTarot.com.vn — một trải nghiệm xem bài Tarot 1-1 cùng Reader chuyên nghiệp.`,
    g.message ? `\n"${g.message}"\n— ${g.senderName}` : "",
    "",
    `Mã quà tặng: ${g.code}`,
    ...facts,
    "",
    `Xem thiệp và đặt lịch (không cần tạo tài khoản): ${g.cardUrl}`,
    "",
    "Tarot mang tính định hướng tham khảo, không thay thế tư vấn y tế, pháp lý hay tài chính.",
    "— XemTarot.com.vn",
  ].join("\n");

  const html = `<!doctype html>
<html lang="vi"><body style="margin:0;padding:0;background:#f6efe9;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#2b1f14;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6efe9;padding:28px 12px;"><tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #ecd9c8;">
    <tr><td style="background:#1a1208;padding:22px 28px;text-align:center;">
      <div style="font-family:Georgia,'Times New Roman',serif;font-size:20px;font-weight:700;color:#ffffff;">🔮 Xem<span style="color:#e8990a;">Tarot</span>.com.vn</div>
    </td></tr>
    <tr><td style="padding:30px 28px 8px;text-align:center;">
      <div style="font-size:44px;line-height:1;">🎁</div>
      <h1 style="margin:12px 0 4px;font-family:Georgia,'Times New Roman',serif;font-size:22px;color:#1a1208;">Bạn nhận được một món quà</h1>
      <div style="font-size:14px;color:#7a6454;">${esc(g.packageName)}</div>
    </td></tr>
    <tr><td style="padding:14px 28px 4px;font-size:14.5px;line-height:1.75;color:#4a3728;">
      <p style="margin:0 0 10px;">Chào <strong>${esc(to)}</strong>,</p>
      <p style="margin:0 0 10px;"><strong>${esc(g.senderName)}</strong> gửi tặng bạn một buổi xem bài Tarot 1-1 cùng Reader chuyên nghiệp.</p>
      ${g.message ? `<p style="margin:14px 0;padding:12px 16px;border-left:4px solid #d4560a;background:#fff4ec;font-family:Georgia,'Times New Roman',serif;font-style:italic;color:#1a1208;white-space:pre-line;">“${esc(g.message)}”<br><span style="font-style:normal;font-size:13px;color:#7a6454;">— ${esc(g.senderName)}</span></p>` : ""}
    </td></tr>
    <tr><td align="center" style="padding:8px 28px 4px;">
      <div style="display:inline-block;padding:12px 28px;border:2px dashed #d4560a;border-radius:14px;background:#fff4ec;">
        <div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#7a6454;">Mã quà tặng</div>
        <div style="font-family:'Courier New',monospace;font-size:24px;font-weight:700;letter-spacing:.08em;color:#d4560a;">${esc(g.code)}</div>
      </div>
    </td></tr>
    ${facts.length ? `<tr><td style="padding:14px 28px 0;font-size:13.5px;line-height:1.8;color:#4a3728;text-align:center;">${facts.map(esc).join("<br>")}</td></tr>` : ""}
    <tr><td align="center" style="padding:22px 28px 10px;">
      <a href="${esc(g.cardUrl)}" style="display:inline-block;background:#d4560a;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:13px 32px;border-radius:28px;">📅 Xem thiệp &amp; đặt lịch</a>
    </td></tr>
    <tr><td style="padding:6px 28px 24px;font-size:12px;line-height:1.7;color:#7a6454;text-align:center;">
      Không cần tạo tài khoản: chọn Reader, khung giờ, điền họ tên và Zalo — buổi xem bài được miễn phí.<br>
      Nếu nút không mở được, hãy dán link này vào trình duyệt:<br>
      <a href="${esc(g.cardUrl)}" style="color:#d4560a;word-break:break-all;">${esc(g.cardUrl)}</a>
    </td></tr>
    <tr><td style="background:#faf5f0;padding:14px 28px;font-size:11px;line-height:1.7;color:#a08c7c;text-align:center;">
      Tarot mang tính định hướng tham khảo. Không thay thế tư vấn y tế, pháp lý hay tài chính.<br>© XemTarot.com.vn — Thuộc VEA Media / VEA Group
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;

  return { subject, html, text };
}
