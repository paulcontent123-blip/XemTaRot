"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, useTransition } from "react";
import { createConsultOrderAction, getConsultAction, listConsultsAction } from "@/lib/actions/consult";
import { getPaymentMethodsAction, getPaymentOrder, type PaymentOrder } from "@/lib/actions/payment";
import { CONSULT_STATE_LABEL, type ConsultConfig, type ConsultDetail, type ConsultSession } from "@/lib/consult";
import { PaymentDetail } from "@/components/payment/payment-detail";
import { ConsultChat } from "./consult-chat";

const money = (n: number) => `${n.toLocaleString("vi-VN")}đ`;
const fmt = (iso: string) => new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

type View = { k: "home" } | { k: "buy" } | { k: "pay"; order: PaymentOrder } | { k: "chat"; detail: ConsultDetail };
type Method = "vietqr" | "momo";

const ACTION_LABEL: Record<ConsultSession["state"], string> = { awaiting_payment: "Thanh toán", ready: "Bắt đầu", active: "Tiếp tục", closed: "Xem lại" };

type Props = { open: boolean; onClose: () => void; config: ConsultConfig; loggedIn: boolean; loginNext: string };

/** Hộp thoại tư vấn: danh sách phiên đã mua (xem lại / tiếp tục) → mua phiên mới (thanh toán) → hỏi đáp. Chỉ dựng khi mở. */
export function ConsultDialog(props: Props) {
  return props.open ? <Dialog {...props} /> : null;
}

function Dialog({ onClose, config, loggedIn, loginNext }: Props) {
  const [view, setView] = useState<View>({ k: "home" });
  const [sessions, setSessions] = useState<ConsultSession[] | null>(null);
  const [momoOn, setMomoOn] = useState(false);
  const [method, setMethod] = useState<Method>("vietqr");
  const [err, setErr] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const reload = useCallback(() => {
    listConsultsAction().then((r) => {
      if (r.ok) setSessions(r.sessions);
      else setErr(r.error);
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (!loggedIn) return;
    reload();
    getPaymentMethodsAction().then((m) => setMomoOn(m.momo));
  }, [loggedIn, reload]);

  function home() {
    setView({ k: "home" });
    setErr(null);
    if (loggedIn) reload();
  }

  function openSession(s: ConsultSession) {
    setErr(null);
    start(async () => {
      if (s.state === "awaiting_payment") {
        const order = s.payment_code ? await getPaymentOrder(s.payment_code) : null;
        if (order) setView({ k: "pay", order });
        else setErr("Không mở được đơn thanh toán, vui lòng thử lại.");
        return;
      }
      const r = await getConsultAction(s.id);
      if (r.ok) setView({ k: "chat", detail: r.detail });
      else setErr(r.error);
    });
  }

  function buy() {
    setErr(null);
    start(async () => {
      const r = await createConsultOrderAction(method);
      if (!r.ok) setErr(r.error);
      else if ("detail" in r) setView({ k: "chat", detail: r.detail });
      else setView({ k: "pay", order: r.order });
    });
  }

  const hasOpen = sessions?.some((s) => s.state === "ready" || s.state === "active" || s.state === "awaiting_payment");

  return (
    <div className="modal-overlay on" onClick={onClose} role="presentation">
      <div className="modal cs-modal" role="dialog" aria-modal="true" aria-label="Trả lời câu hỏi tổng hợp" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="modal-close" onClick={onClose} aria-label="Đóng">
          ×
        </button>

        {view.k !== "home" && (
          <button type="button" className="ai-upgrade-link" style={{ marginBottom: 10, fontSize: 12.5 }} onClick={home}>
            ← Danh sách phiên
          </button>
        )}

        {!loggedIn ? (
          <>
            <div className="modal-title">💬 Trả lời câu hỏi tổng hợp</div>
            <p className="login-notice" role="alert" style={{ marginTop: 12 }}>
              🔒 Bạn cần <strong>đăng nhập</strong> để sử dụng dịch vụ này. Chưa có tài khoản? Đăng ký hoàn toàn miễn phí.{" "}
              <Link href={`/dang-nhap?next=${encodeURIComponent(loginNext)}`} className="font-semibold text-ora underline">
                Đăng nhập
              </Link>{" "}
              ·{" "}
              <Link href="/dang-ky" className="font-semibold text-ora underline">
                Đăng ký
              </Link>
            </p>
          </>
        ) : view.k === "chat" ? (
          <ConsultChat key={view.detail.session.id} initial={view.detail} onChanged={reload} />
        ) : view.k === "pay" ? (
          <PaymentDetail initial={view.order} onClose={home} />
        ) : view.k === "buy" ? (
          <>
            <div className="modal-title">Mua một phiên tư vấn</div>
            <div className="modal-sub">
              {config.minutes} phút · tối đa {config.max_questions} câu hỏi · lưu lại để xem lại bất cứ lúc nào.
            </div>
            <div className="pay-label">Chọn phương thức thanh toán</div>
            <div className="pay-methods" role="radiogroup" aria-label="Phương thức thanh toán">
              {(
                [
                  { key: "vietqr", icon: "🏦", name: "VietQR / Chuyển khoản", desc: "Quét mã hoặc chuyển khoản thủ công, ghi đúng nội dung chuyển khoản.", ready: true },
                  { key: "momo", icon: "🟣", name: "Ví MoMo", desc: "Quét mã QR hoặc chuyển vào ví MoMo của chúng tôi, ghi đúng lời nhắn là mã đơn.", ready: momoOn },
                ] as const
              ).map((m) => (
                <button key={m.key} type="button" role="radio" aria-checked={m.ready && method === m.key} disabled={!m.ready} className={`pay-method${m.ready && method === m.key ? " on" : ""}`} onClick={() => m.ready && setMethod(m.key)}>
                  <span className="pay-radio" aria-hidden />
                  <span className="pay-method-body">
                    <span className="pay-method-name">
                      <span aria-hidden>{m.icon}</span> {m.name}
                      {!m.ready && <span className="pay-soon">Sắp có</span>}
                    </span>
                    <span className="pay-method-desc">{m.desc}</span>
                  </span>
                </button>
              ))}
            </div>
            <div className="pay-summary">
              <span>Phiên tư vấn câu hỏi tổng hợp</span>
              <strong>{money(config.price)}</strong>
            </div>
            <button type="button" className="submit-btn" onClick={buy} disabled={busy}>
              {busy ? "Đang tạo đơn…" : "Xác nhận mua phiên"}
            </button>
            <p className="pay-note">Phiên chỉ dùng được sau khi chúng tôi xác nhận đã nhận tiền. Thời gian chỉ bắt đầu tính khi bạn bấm «Bắt đầu phiên».</p>
          </>
        ) : (
          <>
            <div className="modal-title">💬 Trả lời câu hỏi tổng hợp</div>
            <div className="modal-sub">
              Chia sẻ điều bạn đang trăn trở. Reader sẽ hỏi thêm để hiểu đúng tình huống, rút bài, luận giải riêng cho bạn và trả lời tiếp các câu hỏi của bạn. Toàn bộ cuộc trò chuyện được lưu lại để bạn xem lại.
            </div>
            <div className="modal-price">
              <div className="modal-price-v">
                {config.payment_required ? money(config.price) : "Miễn phí"} <span>{config.payment_required ? "/ phiên" : "trong thời gian thử nghiệm"}</span>
              </div>
              <div className="cs-note" style={{ marginTop: 4 }}>
                ⏱ {config.minutes} phút · ❓ {config.max_questions} câu hỏi
              </div>
            </div>
            <button type="button" className="submit-btn" onClick={() => {
                setErr(null);
                if (config.payment_required) setView({ k: "buy" });
                else buy();
              }} disabled={busy}>
              {config.payment_required ? (hasOpen ? "Mua thêm một phiên mới" : "Mua phiên tư vấn") : "Bắt đầu phiên tư vấn"}
            </button>

            <div className="pay-label" style={{ marginTop: 20 }}>
              Các phiên của bạn
            </div>
            {sessions === null ? (
              <p className="cs-note">Đang tải…</p>
            ) : sessions.length === 0 ? (
              <p className="cs-note">Bạn chưa có phiên nào. Các phiên đã mua và nội dung trao đổi sẽ hiện ở đây để bạn xem lại.</p>
            ) : (
              <div className="cs-list">
                {sessions.map((s) => (
                  <div key={s.id} className="cs-item">
                    <div className="cs-item-b">
                      <div className="cs-item-t">{s.title ?? `Phiên tư vấn ${fmt(s.created_at)}`}</div>
                      <div className="cs-item-m">
                        {CONSULT_STATE_LABEL[s.state]} · {fmt(s.created_at)}
                        {s.started_at ? ` · ${s.questions_used}/${s.max_questions} câu` : ""}
                      </div>
                    </div>
                    <button type="button" className={s.state === "closed" ? "btn-ghost" : "btn-main"} style={{ padding: "7px 16px", fontSize: 12.5 }} onClick={() => openSession(s)} disabled={busy}>
                      {ACTION_LABEL[s.state]}
                    </button>
                  </div>
                ))}
              </div>
            )}
            <p className="cs-note">
              Nội dung trao đổi được lưu trong tài khoản của bạn. Bản tóm tắt đã loại bỏ thông tin cá nhân có thể được dùng để nâng cao chất lượng tư vấn cho các câu hỏi tương tự.{" "}
              <Link href="/tai-khoan/tu-van" className="text-ora underline">
                Xem tất cả trong tài khoản
              </Link>
            </p>
          </>
        )}

        {err && (
          <p role="alert" className="mt-3 text-[13px] text-rose">
            {err}
          </p>
        )}
      </div>
    </div>
  );
}
