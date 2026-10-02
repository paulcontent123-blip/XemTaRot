"use client";

import { useEffect, useState, useTransition } from "react";
import { markPaymentAction, type PaymentOrder } from "@/lib/actions/payment";
import { PAYMENT_STATE, PAYMENT_STATE_CLASS, paymentState, vietQrUrl } from "@/lib/payment";

const money = (n: number) => `${n.toLocaleString("vi-VN")}đ`;

/** Mã các đơn khách vừa tạo, lưu ở trình duyệt để nhắc quay lại thanh toán khi chưa có tài khoản. */
export const ORDERS_KEY = "xt_orders";

export function rememberOrder(code: string) {
  try {
    const list: string[] = JSON.parse(localStorage.getItem(ORDERS_KEY) ?? "[]");
    localStorage.setItem(ORDERS_KEY, JSON.stringify([code, ...list.filter((c) => c !== code)].slice(0, 10)));
  } catch {
    /* trình duyệt chặn localStorage: bỏ qua, khách vẫn xem lại được bằng link /thanh-toan/<mã> */
  }
}

/** Thông tin thanh toán của một đơn: mã QR, số tài khoản, nội dung CK và nút "Đã thanh toán" (hoàn tác được cho tới khi admin xác nhận). */
export function PaymentDetail({ initial, onClose }: { initial: PaymentOrder; onClose?: () => void }) {
  const [order, setOrder] = useState(initial);
  const [copied, setCopied] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (initial.status === "pending") rememberOrder(initial.code);
  }, [initial.code, initial.status]);

  const state = paymentState(order.status, order.confirmed);
  const open = order.status === "pending";

  async function copy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 1500);
    } catch {
      /* trình duyệt chặn clipboard: khách vẫn có thể bôi đen để chép */
    }
  }

  const momo = order.method === "momo";


  function mark(confirmed: boolean) {
    setErr(null);
    start(async () => {
      const res = await markPaymentAction(order.code, confirmed);
      if (res.ok) setOrder({ ...order, confirmed: res.confirmed, reject_reason: res.confirmed ? null : order.reject_reason });
      else setErr(res.error);
    });
  }

  return (
    <>
      <div className="modal-title">Thông tin thanh toán</div>
      <div className="modal-sub">
        {order.title} · <strong>{money(order.amount)}</strong> · Mã đơn <span className="font-mono">{order.code}</span>
        <br />
        <span className={`sp ${PAYMENT_STATE_CLASS[state]}`} style={{ marginTop: 6, display: "inline-block" }}>
          {PAYMENT_STATE[state]}
        </span>
      </div>

      {open && !order.confirmed && order.reject_reason && (
        <p role="alert" className="pay-reject">
          <strong>Ban quản trị chưa xác nhận được khoản chuyển của bạn:</strong> {order.reject_reason}
          <br />
          Vui lòng bổ sung rồi bấm «Tôi đã thanh toán» lại.
        </p>
      )}

      {momo ? (
        order.wallet ? (
          <>
            {open && order.wallet.qr_url && (
              <div className="pay-qr">
                {/* Ảnh QR do admin tải lên (Cloudinary hoặc link ngoài) nên không dùng next/image. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={order.wallet.qr_url} alt="Mã QR ví MoMo nhận tiền" width={240} height={240} style={{ objectFit: "contain", background: "#fff", borderRadius: 10 }} />
              </div>
            )}
            <dl className="pay-info">
              <Row label="Ví MoMo" value={order.wallet.phone} onCopy={() => copy("no", order.wallet!.phone)} copied={copied === "no"} mono />
              <Row label="Tên chủ ví" value={order.wallet.owner_name} />
              <Row label="Số tiền" value={money(order.amount)} onCopy={() => copy("amt", String(order.amount))} copied={copied === "amt"} />
              <Row label="Lời nhắn" value={order.code} onCopy={() => copy("code", order.code)} copied={copied === "code"} mono highlight />
            </dl>
          </>
        ) : (
          <p className="pay-note">Ví MoMo nhận tiền đang được cập nhật. Vui lòng nhắn Zalo kèm mã đơn <strong>{order.code}</strong> để được hướng dẫn.</p>
        )
      ) : order.account ? (
        <>
          {open && (
            <div className="pay-qr">
              {/* Ảnh QR từ img.vietqr.io (động theo số tiền + nội dung) nên không dùng next/image. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={vietQrUrl(order.account, order.amount, order.code)} alt={`Mã VietQR thanh toán ${money(order.amount)}`} width={240} height={240} />
            </div>
          )}
          <dl className="pay-info">
            <Row label="Ngân hàng" value={order.account.bank_name} />
            <Row label="Số tài khoản" value={order.account.account_no} onCopy={() => copy("no", order.account!.account_no)} copied={copied === "no"} mono />
            <Row label="Chủ tài khoản" value={order.account.account_name} />
            <Row label="Số tiền" value={money(order.amount)} onCopy={() => copy("amt", String(order.amount))} copied={copied === "amt"} />
            <Row label="Nội dung CK" value={order.code} onCopy={() => copy("code", order.code)} copied={copied === "code"} mono highlight />
          </dl>
        </>
      ) : (
        <p className="pay-note">Tài khoản nhận tiền đang được cập nhật. Vui lòng nhắn Zalo kèm mã đơn <strong>{order.code}</strong> để được hướng dẫn.</p>
      )}

      {err && (
        <p role="alert" className="mb-3 text-[13px] text-rose">
          {err}
        </p>
      )}

      {open && !order.confirmed && (
        <>
          <p className="pay-note" style={{ marginTop: 0 }}>
            Ghi <strong>đúng nội dung chuyển khoản</strong>. Sau khi chuyển khoản xong, hãy bấm nút bên dưới để chúng tôi đối soát.
          </p>
          <button type="button" className="submit-btn" onClick={() => mark(true)} disabled={pending}>
            {pending ? "Đang cập nhật…" : "✓ Tôi đã thanh toán"}
          </button>
        </>
      )}
      {open && order.confirmed && (
        <>
          <p className="pay-note" style={{ marginTop: 0 }}>
            Đã ghi nhận bạn đã thanh toán. Ban quản trị sẽ đối soát và xác nhận trong vòng 2 giờ (giờ hành chính). Bấm nhầm? Bạn có thể hoàn tác trước khi được xác nhận.
          </p>
          <button type="button" className="btn-ghost" style={{ width: "100%" }} onClick={() => mark(false)} disabled={pending}>
            {pending ? "Đang cập nhật…" : "Tôi chưa chuyển khoản"}
          </button>
        </>
      )}
      {order.status === "paid" && <p className="pay-note">Đã nhận tiền cho đơn này. Cảm ơn bạn!</p>}
      {order.status === "refunded" && <p className="pay-note">Đơn này đã được hoàn tiền. Nếu cần hỗ trợ thêm, vui lòng liên hệ với chúng tôi.</p>}
      {order.status === "cancelled" && <p className="pay-note">Đơn này đã bị hủy. Vui lòng tạo đơn mới nếu bạn vẫn muốn thanh toán.</p>}

      {onClose && (
        <button type="button" className="btn-ghost" style={{ width: "100%", marginTop: 10 }} onClick={onClose}>
          Đóng
        </button>
      )}
    </>
  );
}

function Row({ label, value, onCopy, copied, mono, highlight }: { label: string; value: string; onCopy?: () => void; copied?: boolean; mono?: boolean; highlight?: boolean }) {
  return (
    <div className={`pay-row${highlight ? " hl" : ""}`}>
      <dt>{label}</dt>
      <dd className={mono ? "font-mono" : undefined}>
        {value}
        {onCopy && (
          <button type="button" className="pay-copy" onClick={onCopy}>
            {copied ? "Đã chép" : "Chép"}
          </button>
        )}
      </dd>
    </div>
  );
}
