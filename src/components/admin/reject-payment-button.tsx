"use client";

import { useRef } from "react";

/** Nút "Từ chối": hỏi lý do (bắt buộc) rồi gửi form; lý do hiện cho khách ở trang thanh toán. */
export function RejectPaymentButton({ code }: { code: string }) {
  const reason = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={reason} type="hidden" name="reason" />
      <button
        className="act-btn act-del"
        onClick={(e) => {
          const text = window.prompt(`Lý do từ chối đơn ${code} (khách sẽ thấy nội dung này), ví dụ: Chuyển chưa đủ tiền, còn thiếu 50.000đ`, "")?.trim();
          if (!text || text.length < 3) return e.preventDefault();
          if (reason.current) reason.current.value = text;
        }}
      >
        Từ chối
      </button>
    </>
  );
}
