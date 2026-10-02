"use client";

import { useState } from "react";

/** Soạn sẵn tin nhắn gửi thiệp + link cho người nhận (Zalo: chép rồi dán; email: mở sẵn thư). Admin gửi xong thì đánh dấu "Đã gửi thiệp". */
export function GiftCardComposer({
  cardUrl,
  code,
  senderName,
  recipientName,
  packageName,
  expiresAt,
  zalo,
  email,
}: {
  cardUrl: string;
  code: string;
  senderName: string;
  recipientName: string | null;
  packageName: string;
  expiresAt: string | null;
  zalo: string | null;
  email: string | null;
}) {
  const [copied, setCopied] = useState(false);
  const expiry = expiresAt ? new Date(expiresAt).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : null;
  const subject = `${senderName} gửi tặng bạn một món quà từ XemTarot`;
  const text = [
    `Chào ${recipientName || "bạn"} 🎁`,
    `${senderName} gửi tặng bạn ${packageName} từ XemTarot.com.vn — một buổi xem bài Tarot 1-1 cùng Reader chuyên nghiệp.`,
    `Mã quà tặng: ${code}${expiry ? ` (dùng đến ${expiry})` : ""}`,
    `Xem thiệp và đặt lịch: ${cardUrl}`,
  ].join("\n");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* trình duyệt chặn clipboard: admin có thể bôi đen để chép */
    }
  }

  return (
    <div className="mt-5 border-t border-border pt-4">
      <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted">Gửi thiệp cho người nhận</div>
      <textarea readOnly value={text} rows={6} className="w-full rounded-lg border border-border bg-bg2 p-3 text-[12.5px] leading-[1.7] text-ink2" aria-label="Nội dung tin nhắn gửi thiệp" />
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className="act-btn" onClick={copy}>
          {copied ? "✓ Đã chép" : "📋 Chép nội dung"}
        </button>
        {zalo && (
          <a href={`https://zalo.me/${zalo.replace(/[^\d]/g, "")}`} target="_blank" rel="noopener noreferrer" className="act-btn">
            💬 Mở Zalo người nhận
          </a>
        )}
        {email && (
          <a href={`mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`} className="act-btn">
            ✉️ Soạn email
          </a>
        )}
        <a href={cardUrl} target="_blank" rel="noopener noreferrer" className="act-btn">
          👁 Xem thiệp
        </a>
      </div>
    </div>
  );
}
