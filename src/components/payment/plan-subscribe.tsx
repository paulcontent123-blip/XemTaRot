"use client";

import { useState } from "react";
import { PaymentModal } from "./payment-modal";

/** Nút "Đăng ký / Gia hạn" của một gói trả phí ở trang tài khoản, mở cửa sổ thanh toán. */
export function PlanSubscribe({
  slug,
  name,
  price,
  periodLabel,
  account,
  renew,
  store = false,
}: {
  slug: string;
  name: string;
  price: number;
  periodLabel: string;
  account: string;
  renew: boolean;
  /** Đang chạy gói khác: gói mua thêm được cất vào kho, khách chọn lúc nào dùng. */
  store?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn-main" onClick={() => setOpen(true)}>
        {store ? "Mua thêm (cất vào kho)" : renew ? "Gia hạn gói" : "Đăng ký gói"}
      </button>
      <PaymentModal
        open={open}
        onClose={() => setOpen(false)}
        item={{
          kind: "plan",
          ref: slug,
          title: `${store ? "Mua thêm" : renew ? "Gia hạn" : "Đăng ký"} gói ${name}`,
          subtitle: (
            <>
              {price.toLocaleString("vi-VN")}đ cho một {periodLabel} sử dụng, tài khoản <strong className="text-ink">{account}</strong>.{store && " Bạn đang dùng gói khác nên gói này sẽ được cất vào kho; bạn tự chọn lúc nào dùng và không mất ngày nào của gói hiện tại."}
            </>
          ),
          summary: store ? `Gói ${name} · theo ${periodLabel} (cất vào kho gói)` : `Gói ${name} · theo ${periodLabel}`,
          amount: price,
          confirmLabel: store ? "Xác nhận mua thêm" : renew ? "Xác nhận gia hạn" : "Xác nhận đăng ký",
        }}
        loginNext="/tai-khoan/goi"
      />
    </>
  );
}
