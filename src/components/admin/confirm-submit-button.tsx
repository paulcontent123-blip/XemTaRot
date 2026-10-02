"use client";

/** Nút gửi form có hộp thoại xác nhận (dùng cho thao tác không hoàn tác được như ghi nhận thanh toán, xóa). */
export function ConfirmSubmitButton({ message, className, children }: { message: string; className?: string; children: React.ReactNode }) {
  return (
    <button
      className={className}
      onClick={(e) => {
        if (!confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
