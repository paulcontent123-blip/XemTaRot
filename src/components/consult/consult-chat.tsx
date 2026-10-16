"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { closeConsultAction, finalizeConsultAction, sendConsultMessageAction, startConsultAction } from "@/lib/actions/consult";
import type { ConsultDetail } from "@/lib/consult";
import { ConsultBubble } from "./consult-transcript";

const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

type Props = {
  initial: ConsultDetail;
  /** Gọi sau mỗi thay đổi để hộp thoại cập nhật danh sách phiên. */
  onChanged?: () => void;
};

/** Khung hỏi đáp của một phiên: bắt đầu → trò chuyện (đếm ngược thời gian + số câu hỏi) → tóm tắt khi kết thúc. */
export function ConsultChat({ initial, onChanged }: Props) {
  const [detail, setDetail] = useState(initial);
  const [input, setInput] = useState("");
  const [pendingText, setPendingText] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [finalizing, setFinalizing] = useState(false);
  const [busy, start] = useTransition();
  const [nowMs, setNowMs] = useState(() => new Date(initial.session.now).getTime());
  const box = useRef<HTMLDivElement>(null);
  const finalizeTried = useRef(false);
  const { session, messages } = detail;

  // Đồng hồ máy chủ - đồng hồ máy khách, để đếm ngược đúng dù máy khách chạy lệch giờ.
  const offset = useRef(0);
  useEffect(() => {
    offset.current = new Date(initial.session.now).getTime() - Date.now();
  }, [initial.session.now]);
  const apply = useCallback((d: ConsultDetail) => {
    const serverNow = new Date(d.session.now).getTime();
    offset.current = serverNow - Date.now();
    setNowMs(serverNow);
    setDetail(d);
  }, []);

  const endsAt = session.ends_at ? new Date(session.ends_at).getTime() : 0;
  const left = endsAt - nowMs;
  const active = session.state === "active" && left > 0;
  const outOfQuestions = session.questions_used >= session.max_questions;

  useEffect(() => {
    if (session.state !== "active") return;
    const id = setInterval(() => setNowMs(Date.now() + offset.current), 1000);
    return () => clearInterval(id);
  }, [session.state]);

  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, pendingText, busy]);

  // Hết giờ / hết câu hỏi / khách đóng → tạo bản tóm tắt (một lần).
  const needsSummary = !!session.started_at && !session.summary && (session.state === "closed" || (session.state === "active" && left <= 0));
  useEffect(() => {
    if (!needsSummary || finalizeTried.current) return;
    finalizeTried.current = true;
    setFinalizing(true);
    finalizeConsultAction(session.id).then((r) => {
      setFinalizing(false);
      if (r.ok) {
        apply(r.detail);
        onChanged?.();
      }
    });
  }, [needsSummary, session.id, onChanged, apply]);

  function begin() {
    setErr(null);
    start(async () => {
      const r = await startConsultAction(session.id);
      if (r.ok) {
        apply(r.detail);
        onChanged?.();
      } else setErr(r.error);
    });
  }

  function send() {
    const text = input.trim();
    if (!text || busy || !active) return;
    setErr(null);
    setInput("");
    setPendingText(text);
    start(async () => {
      const r = await sendConsultMessageAction(session.id, text);
      setPendingText(null);
      if (r.ok) {
        apply(r.detail);
        onChanged?.();
      } else {
        setErr(r.error);
        setInput(text);
      }
    });
  }

  function close() {
    if (!window.confirm("Kết thúc phiên tư vấn ngay bây giờ? Số câu hỏi và thời gian còn lại sẽ không được hoàn lại.")) return;
    setErr(null);
    setFinalizing(true);
    finalizeTried.current = true;
    start(async () => {
      const r = await closeConsultAction(session.id);
      setFinalizing(false);
      if (r.ok) {
        apply(r.detail);
        onChanged?.();
      } else setErr(r.error);
    });
  }

  const title = session.title ?? "Phiên tư vấn";

  return (
    <>
      <div className="cs-bar">
        <div className="cs-bar-t">{title}</div>
        {session.state === "active" && (
          <>
            <span className={`cs-chip${left < 5 * 60_000 ? " warn" : ""}`} aria-label="Thời gian còn lại">⏱ {mmss(left)}</span>
            <span className={`cs-chip${session.max_questions - session.questions_used <= 2 ? " warn" : ""}`} aria-label="Số câu hỏi đã dùng">
              ❓ {session.questions_used}/{session.max_questions} câu
            </span>
          </>
        )}
        {session.state === "closed" && <span className="cs-chip">Đã kết thúc · {session.questions_used}/{session.max_questions} câu</span>}
      </div>

      {session.state === "ready" ? (
        <div className="cs-box cs-center">
          <p style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)", marginBottom: 6 }}>Phiên của bạn đã sẵn sàng ✨</p>
          <p className="cs-note" style={{ marginBottom: 14 }}>
            Bạn có {session.max_minutes} phút và tối đa {session.max_questions} câu hỏi. Thời gian chỉ bắt đầu tính khi bạn bấm nút bên dưới — hãy chuẩn bị sẵn điều muốn hỏi nhé.
          </p>
          <button type="button" className="btn-main" onClick={begin} disabled={busy}>
            {busy ? "Đang bắt đầu…" : "Bắt đầu phiên"}
          </button>
        </div>
      ) : (
        <div className="cs-box">
          <div ref={box} className="ai-chat-msgs" aria-live="polite">
            {messages.map((m) => (
              <ConsultBubble key={m.id} m={m} />
            ))}
            {pendingText && <div className="msg-user" style={{ whiteSpace: "pre-line" }}>{pendingText}</div>}
            {busy && pendingText && (
              <div className="msg-ai" aria-label="Reader đang soạn tin">
                <span className="ai-dots">
                  <i />
                  <i />
                  <i />
                </span>
              </div>
            )}
          </div>

          {session.summary && (
            <div className="cs-sum">
              <b>📝 Tóm tắt phiên tư vấn</b>
              {session.summary}
            </div>
          )}
          {finalizing && !session.summary && <div className="cs-sum"><b>📝 Đang tổng hợp cuộc trò chuyện…</b>Vui lòng chờ trong giây lát.</div>}
          {!finalizing && needsSummary && !session.summary && <p className="cs-note" style={{ padding: "0 14px 12px" }}>Bản tóm tắt sẽ được cập nhật sau ít phút; bạn có thể mở lại phiên này trong mục lịch sử.</p>}

          {session.state === "closed" || left <= 0 ? (
            <p className="cs-note" style={{ padding: "0 14px 12px", textAlign: "center" }}>
              {outOfQuestions ? "Bạn đã dùng hết số câu hỏi của phiên." : session.state === "closed" && session.questions_used < session.max_questions && left > 0 ? "Phiên tư vấn đã kết thúc." : "Đã hết thời gian của phiên tư vấn."}
            </p>
          ) : (
            <div className="ai-foot">
              <form
                className="ai-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  send();
                }}
              >
                <input
                  className="ai-main-inp"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  maxLength={800}
                  placeholder="Nhập câu hỏi hoặc trả lời Reader…"
                  disabled={busy}
                  aria-label="Tin nhắn cho Reader"
                  autoFocus
                />
                <button className="ai-send-btn" disabled={busy || !input.trim()}>
                  Gửi
                </button>
              </form>
              <div className="cs-note" style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                <span>Các câu Reader hỏi lại để làm rõ không tính vào số câu hỏi.</span>
                <button type="button" className="ai-upgrade-link" onClick={close} disabled={busy}>
                  Kết thúc phiên
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {err && (
        <p role="alert" className="mt-3 text-[13px] text-rose">
          {err}
        </p>
      )}
    </>
  );
}
