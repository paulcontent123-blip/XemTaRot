"use client";

import { useRef } from "react";

/** Nút "Hoàn tiền": hỏi ghi chú hoàn tiền (bắt buộc, gửi cho khách trong email) rồi gửi form. */
export function RefundPaymentButton({ code, amount, kind }: { code: string; amount: string; kind: "plan" | "booking" | "gift" | "consult" }) {
  const note = useRef<HTMLInputElement>(null);
  const effect = kind === "plan" ? "Gói của khách sẽ bị thu hồi về gói miễn phí." : kind === "booking" ? "Lịch của khách sẽ bị hủy và mở lại khung giờ." : kind === "consult" ? "Phiên tư vấn của khách sẽ bị hủy (không dùng được nữa)." : "Quà tặng sẽ bị hủy.";
  return (
    <>
      <input ref={note} type="hidden" name="note" />
      <button
        className="act-btn act-del"
        onClick={(e) => {
          const text = window
            .prompt(`Ghi nhận ĐÃ HOÀN ${amount} cho đơn ${code}. ${effect}\nBạn cần tự chuyển tiền cho khách trước (hệ thống không tự chuyển).\n\nGhi chú hoàn tiền (khách sẽ thấy), ví dụ: Đã chuyển lại ${amount} về TK Vietcombank lúc 10:30:`, "")
            ?.trim();
          if (!text || text.length < 3) return e.preventDefault();
          if (note.current) note.current.value = text;
        }}
      >
        Hoàn tiền
      </button>
    </>
  );
}
