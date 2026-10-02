"use client";

import { useEffect } from "react";

/** Thanh công cụ (ẩn khi in) + tự mở hộp thoại in sau khi phông chữ tải xong để người dùng chọn "Lưu thành PDF". */
export function AutoPrint() {
  useEffect(() => {
    let cancelled = false;
    document.fonts.ready.then(() => {
      if (!cancelled) setTimeout(() => window.print(), 500);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="nk-toolbar">
      <button type="button" onClick={() => window.print()} className="btn-main" style={{ padding: "9px 20px", fontSize: 13 }}>
        📄 In / Lưu thành PDF
      </button>
      <button type="button" onClick={() => window.close()} className="btn-ghost" style={{ padding: "8px 18px", fontSize: 13 }}>
        Đóng
      </button>
    </div>
  );
}
