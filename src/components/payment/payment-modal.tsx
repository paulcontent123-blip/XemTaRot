"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { createPaymentAction, getPaymentMethodsAction, type PaymentOrder } from "@/lib/actions/payment";
import type { PaymentKind } from "@/lib/payment";
import { PaymentDetail } from "./payment-detail";

const money = (n: number) => `${n.toLocaleString("vi-VN")}đ`;

export type PayItem = {
  kind: PaymentKind;
  /** slug gói (kind = plan) hoặc id lịch / quà tặng */
  ref: string;
  title: string;
  subtitle: React.ReactNode;
  /** dòng tóm tắt, ví dụ "Gói AI Premium · theo tháng" */
  summary: string;
  amount: number;
  confirmLabel?: string;
};

type MethodKey = "vietqr" | "momo";

// TechSpec: VietQR + Momo. MoMo chỉ bật khi admin đã bật một ví MoMo nhận tiền (getPaymentMethodsAction); chưa có thì hiện "Sắp có".
const METHODS: { key: MethodKey; icon: string; name: string; desc: string }[] = [
  { key: "vietqr", icon: "🏦", name: "VietQR / Chuyển khoản", desc: "Quét mã hoặc chuyển khoản thủ công, ghi đúng nội dung chuyển khoản." },
  { key: "momo", icon: "🟣", name: "Ví MoMo", desc: "Quét mã QR hoặc chuyển vào ví MoMo của chúng tôi, ghi đúng lời nhắn là mã đơn." },
];

type Props = {
  open: boolean;
  onClose: () => void;
  /** Mục cần thanh toán (bước chọn phương thức → tạo đơn). Bỏ trống nếu chỉ xem lại đơn có sẵn qua `order`. */
  item?: PayItem;
  /** Đơn có sẵn: mở thẳng thông tin thanh toán (xem lại QR). */
  order?: PaymentOrder;
  loginNext?: string;
};

/**
 * Cửa sổ thanh toán: chọn phương thức → xác nhận tạo đơn → thông tin thanh toán (QR + nút "Đã thanh toán").
 * Chỉ dựng khi mở: mỗi lần mở lại là một cửa sổ mới.
 */
export function PaymentModal(props: Props) {
  return props.open ? <PaymentDialog {...props} /> : null;
}

function PaymentDialog({ onClose, item, order: existing, loginNext }: Props) {
  const [method, setMethod] = useState<MethodKey>("vietqr");
  const [momoOn, setMomoOn] = useState(false);
  const [order, setOrder] = useState<PaymentOrder | null>(existing ?? null);
  const [err, setErr] = useState<{ text: string; needLogin?: boolean } | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    getPaymentMethodsAction().then((m) => setMomoOn(m.momo));
  }, []);

  function confirm() {
    if (!item) return;
    setErr(null);
    start(async () => {
      const res = await createPaymentAction({ kind: item.kind, ref: item.ref, method });
      if (res.ok) setOrder(res.order);
      else setErr({ text: res.error, needLogin: res.needLogin });
    });
  }

  return (
    <div className="modal-overlay on" onClick={onClose} role="presentation">
      <div className="modal pay-modal" role="dialog" aria-modal="true" aria-label={item?.title ?? "Thông tin thanh toán"} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="modal-close" onClick={onClose} aria-label="Đóng">
          ×
        </button>

        {order ? (
          <PaymentDetail initial={order} onClose={onClose} />
        ) : (
          item && (
            <>
              <div className="modal-title">{item.title}</div>
              <div className="modal-sub">{item.subtitle}</div>

              <div className="pay-label">Chọn phương thức thanh toán</div>
              <div className="pay-methods" role="radiogroup" aria-label="Phương thức thanh toán">
                {METHODS.map((m) => {
                  const ready = m.key === "vietqr" || momoOn;
                  return (
                  <button
                    key={m.key}
                    type="button"
                    role="radio"
                    aria-checked={ready && method === m.key}
                    disabled={!ready}
                    className={`pay-method${ready && method === m.key ? " on" : ""}`}
                    onClick={() => ready && setMethod(m.key)}
                  >
                    <span className="pay-radio" aria-hidden />
                    <span className="pay-method-body">
                      <span className="pay-method-name">
                        <span aria-hidden>{m.icon}</span> {m.name}
                        {!ready && <span className="pay-soon">Sắp có</span>}
                      </span>
                      <span className="pay-method-desc">{m.desc}</span>
                    </span>
                  </button>
                  );
                })}
              </div>

              <div className="pay-summary">
                <span>{item.summary}</span>
                <strong>{money(item.amount)}</strong>
              </div>

              {err && (
                <p role="alert" className="mb-3 text-[13px] text-rose">
                  {err.text}{" "}
                  {err.needLogin && (
                    <Link href={`/dang-nhap${loginNext ? `?next=${encodeURIComponent(loginNext)}` : ""}`} className="underline">
                      Đăng nhập
                    </Link>
                  )}
                </p>
              )}
              <button type="button" className="submit-btn" onClick={confirm} disabled={pending}>
                {pending ? "Đang tạo đơn…" : (item.confirmLabel ?? "Xác nhận đăng ký")}
              </button>
              <p className="pay-note">
                Bấm xác nhận để tạo đơn. Đơn ở trạng thái <strong>chưa thanh toán</strong> cho tới khi bạn chuyển khoản và bấm «Đã thanh toán»; sau đó ban quản trị đối soát và kích hoạt cho bạn.
              </p>
            </>
          )
        )}
      </div>
    </div>
  );
}
