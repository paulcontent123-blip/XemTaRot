"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { listPendingOrdersAction, type PaymentOrder } from "@/lib/actions/payment";
import { PAYMENT_STATE, paymentState } from "@/lib/payment";
import { ORDERS_KEY } from "./payment-detail";

/** Nhắc khách quay lại các đơn chưa được xác nhận (mã đơn lưu ở trình duyệt), dù đã lỡ tắt cửa sổ QR. */
export function PendingOrders() {
  const [orders, setOrders] = useState<PaymentOrder[]>([]);

  useEffect(() => {
    let codes: string[] = [];
    try {
      codes = JSON.parse(localStorage.getItem(ORDERS_KEY) ?? "[]");
    } catch {
      return;
    }
    if (!Array.isArray(codes) || codes.length === 0) return;
    listPendingOrdersAction(codes).then(setOrders);
  }, []);

  if (orders.length === 0) return null;
  return (
    <div className="hb" style={{ marginBottom: 20 }} role="status">
      <div className="hb-t">💳 Bạn có đơn chưa hoàn tất thanh toán</div>
      <ul className="mt-2 flex flex-col gap-2 text-[13px]">
        {orders.map((o) => (
          <li key={o.code} className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>{o.title}</strong> · {o.amount.toLocaleString("vi-VN")}đ · <span className="font-mono">{o.code}</span> · {PAYMENT_STATE[paymentState(o.status, o.confirmed)]}
            </span>
            <Link href={`/thanh-toan/${o.code}`} className="act-btn">
              Xem thanh toán
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
