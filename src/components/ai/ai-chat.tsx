"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { askAiAction, interpretAiAction, type AiCard } from "@/lib/actions/ai";
import { OPEN_UPGRADE_EVENT } from "./upgrade-button";
import { LoginNotice } from "@/components/login-notice";
import { SpeakButton } from "./speak-button";
import { UpgradeModal, type UpgradePlan } from "./upgrade-modal";

type Msg =
  | { id: string; kind: "ai"; text: string }
  | { id: string; kind: "user"; text: string }
  | { id: string; kind: "flip"; chatId: string; cards: AiCard[]; flipped: boolean[] }
  | { id: string; kind: "answer"; text: string }
  | { id: string; kind: "typing" }
  | { id: string; kind: "error"; text: string };

/** Như Msg nhưng không cần id (Omit phải áp lên từng thành viên của union). */
type NewMsg = Msg extends infer M ? (M extends { id: string } ? Omit<M, "id"> & { id?: string } : never) : never;

export type AiHistoryView = { id: string; question: string; cards: AiCard[]; answer: string };

type Props = {
  initialRemaining: number | null;
  initialHistory: AiHistoryView[];
  /** null khi chưa cấu hình gói AI trả phí trong bảng plans */
  upgrade: UpgradePlan | null;
  /** tên hiển thị của tài khoản đang đăng nhập; null = khách */
  account: string | null;
};

const WELCOME =
  "Chào bạn ✨ Tôi là AI Tarot Reader của XemTarot.com.vn. Hãy chia sẻ câu hỏi hay tình huống bạn đang trăn trở — tôi sẽ rút bài và phân tích chuyên sâu theo bối cảnh riêng của bạn.\n\nBạn đang muốn hỏi về tình yêu, công việc, tài chính hay điều gì khác? 🌙";

const CHIPS = [
  { label: "❤️ Tình cảm", q: "Tình hình tình cảm của mình hiện tại thế nào?" },
  { label: "💼 Công việc", q: "Công việc của mình sắp tới có gì đáng lo không?" },
  { label: "💰 Tài chính", q: "Vận tài chính tháng này của mình ra sao?" },
];

let seq = 0;
const nid = () => `m${++seq}`;

/** Hiển thị **in đậm** trong câu trả lời của AI; phần còn lại là văn bản thuần (không render HTML nên an toàn). */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : <span key={i}>{part}</span>))}
    </>
  );
}

/** Khung chat AI Tarot theo thiết kế gốc: chip gợi ý → câu hỏi → 3 lá úp trong bubble (bấm để lật) → luận giải → cổng 1 câu/ngày. */
export function AiChat({ initialRemaining, initialHistory, upgrade, account }: Props) {
  const [messages, setMessages] = useState<Msg[]>(() => {
    const list: Msg[] = [{ id: nid(), kind: "ai", text: WELCOME }];
    for (const h of initialHistory) {
      list.push({ id: nid(), kind: "user", text: h.question });
      list.push({ id: nid(), kind: "flip", chatId: h.id, cards: h.cards, flipped: h.cards.map(() => true) });
      list.push({ id: nid(), kind: "answer", text: h.answer });
    }
    return list;
  });
  const [remaining, setRemaining] = useState<number | null>(initialRemaining);
  const [needLogin, setNeedLogin] = useState(false);
  const [chipsHidden, setChipsHidden] = useState(initialHistory.length > 0);
  const [input, setInput] = useState("");
  const [modal, setModal] = useState(false);
  const [busy, startBusy] = useTransition();
  const box = useRef<HTMLDivElement>(null);

  const pendingFlip = messages.some((m) => m.kind === "flip" && m.flipped.some((f) => !f));
  const outOfQuota = remaining !== null && remaining <= 0;

  useEffect(() => {
    const open = () => setModal(true);
    window.addEventListener(OPEN_UPGRADE_EVENT, open);
    return () => window.removeEventListener(OPEN_UPGRADE_EVENT, open);
  }, []);

  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const push = (m: NewMsg) => setMessages((prev) => [...prev, { ...m, id: m.id ?? nid() } as Msg]);

  function send(q: string) {
    const text = q.trim();
    if (!text || busy || pendingFlip) return;
    if (!account) return setNeedLogin(true);
    if (outOfQuota) return setModal(true);

    setInput("");
    setChipsHidden(true);
    push({ kind: "user", text });
    startBusy(async () => {
      const res = await askAiAction(text);
      if (!res.ok) {
        if (res.code === "login") return setNeedLogin(true);
        push({ kind: "error", text: res.error });
        if (res.code === "limit") {
          setRemaining(0);
          setTimeout(() => setModal(true), 800);
        }
        return;
      }
      setRemaining(res.remaining);
      push({ kind: "flip", chatId: res.id, cards: res.cards, flipped: res.cards.map(() => false) });
    });
  }

  function flip(msgId: string, index: number) {
    const target = messages.find((m) => m.id === msgId);
    if (!target || target.kind !== "flip" || target.flipped[index]) return;
    const flipped = target.flipped.map((f, i) => f || i === index);
    setMessages((prev) => prev.map((m) => (m.id === msgId && m.kind === "flip" ? { ...m, flipped } : m)));

    if (flipped.every(Boolean)) {
      const typingId = nid();
      setTimeout(() => {
        push({ id: typingId, kind: "typing" });
        startBusy(async () => {
          const res = await interpretAiAction(target.chatId);
          setMessages((prev) => prev.filter((m) => m.id !== typingId));
          if (res.ok) {
            push({ kind: "answer", text: res.answer });
            if (outOfQuota || remaining === 0) setTimeout(() => setModal(true), 1200);
          } else {
            // Server đã hoàn lại lượt hỏi.
            setRemaining((r) => (r === null ? r : r + 1));
            push({ kind: "error", text: res.error });
          }
        });
      }, 600);
    }
  }

  return (
    <>
      <div className="ai-demo" style={{ boxShadow: "var(--sh2)" }}>
        <div className="ai-head">
          <div style={{ fontSize: 20 }}>🔮</div>
          <div>
            <div className="ai-title">AI Tarot Reader</div>
            <div className="ai-powered">Powered by LLM · Phân tích bối cảnh riêng</div>
          </div>
          <div className="ai-online">● Online</div>
        </div>

        <div ref={box} className="ai-chat-msgs" aria-live="polite">
          {messages.map((m) => {
            switch (m.kind) {
              case "user":
                return (
                  <div key={m.id} className="msg-user">
                    {m.text}
                  </div>
                );
              case "ai":
                return (
                  <div key={m.id} className="msg-ai" style={{ whiteSpace: "pre-line" }}>
                    {m.text}
                  </div>
                );
              case "typing":
                return (
                  <div key={m.id} className="msg-ai" aria-label="AI đang luận giải">
                    <span className="ai-dots">
                      <i />
                      <i />
                      <i />
                    </span>
                  </div>
                );
              case "error":
                return (
                  <div key={m.id} className="msg-ai ai-err" role="alert">
                    {m.text}
                  </div>
                );
              case "answer":
                return (
                  <div key={m.id} className="msg-ai" style={{ whiteSpace: "pre-line" }}>
                    <Rich text={m.text} />
                    <SpeakButton text={m.text} />
                    <div className="ai-cta">
                      Muốn phân tích sâu hơn?{" "}
                      <Link href="/dat-lich" className="font-semibold text-ora">
                        Đặt lịch Reader chuyên nghiệp →
                      </Link>
                    </div>
                  </div>
                );
              case "flip": {
                const allDone = m.flipped.every(Boolean);
                return (
                  <div key={m.id} className="msg-ai">
                    Hãy để tôi kết nối với năng lượng của bạn... 🔮
                    <div className="ai-cards">
                      {m.cards.map((c, i) => (
                        <div key={c.slug} className="ai-card-wrap">
                          <button
                            type="button"
                            className={`ai-card${m.flipped[i] ? " on" : ""}`}
                            onClick={() => flip(m.id, i)}
                            disabled={m.flipped[i] || busy}
                            aria-label={m.flipped[i] ? `${c.position}: ${c.nameEn}` : `Lật lá ${c.position}`}
                          >
                            {m.flipped[i] ? (
                              <span className="ai-card-face" style={c.reversed ? { transform: "rotate(180deg)" } : undefined}>
                                <span className="ai-card-ico">{c.symbol}</span>
                                <span className="ai-card-name">{c.nameEn}</span>
                              </span>
                            ) : (
                              "🂠"
                            )}
                          </button>
                          <span className="ai-card-pos">{c.position}</span>
                        </div>
                      ))}
                    </div>
                    {!allDone && <div className="ai-hint">Bấm từng lá để lật và nhận phân tích</div>}
                  </div>
                );
              }
            }
          })}
        </div>

        <div className="ai-foot">
          {!chipsHidden && (
            <div className="ai-chips">
              {CHIPS.map((c) => (
                <button key={c.q} type="button" className="ai-chip" onClick={() => send(c.q)} disabled={busy}>
                  {c.label}
                </button>
              ))}
            </div>
          )}
          <form
            className="ai-form"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <input
              className="ai-main-inp"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={500}
              placeholder={pendingFlip ? "Hãy lật đủ 3 lá bài trước nhé…" : "Nhập câu hỏi của bạn..."}
              disabled={pendingFlip}
              aria-label="Câu hỏi cho AI Tarot"
            />
            <button className="ai-send-btn" disabled={busy || pendingFlip || !input.trim()}>
              Gửi
            </button>
          </form>
        </div>

        {needLogin && <LoginNotice what="hỏi AI Tarot" />}

        <div className="ai-limit">
          {!account ? (
            <>Đăng ký / đăng nhập miễn phí để hỏi AI Tarot (gói Free: 1 câu mỗi ngày)</>
          ) : remaining === null ? (
            <>Bạn đang dùng gói không giới hạn ✨</>
          ) : (
            <>
              Còn <strong style={{ color: "var(--ora)" }}>{Math.max(0, remaining)}</strong> câu miễn phí hôm nay ·{" "}
              {upgrade && (
                <button type="button" className="ai-upgrade-link" onClick={() => setModal(true)}>
                  Nâng cấp không giới hạn →
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {upgrade && <UpgradeModal open={modal} onClose={() => setModal(false)} plan={upgrade} account={account} />}
    </>
  );
}
