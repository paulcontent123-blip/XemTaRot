"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { LoginNotice } from "@/components/login-notice";
import { canDraw, hasLoginHint } from "@/lib/login-hint";
import { drawReadingAction } from "@/lib/actions/reading";
import type { Reading } from "@/lib/tarot/reading";
import { cardSymbol } from "@/lib/tarot/symbol";
import type { TopicOption } from "@/lib/tarot/types";
import { ArcFan } from "./arc-fan";

const BREATH_SECONDS = 5;

/**
 * Khung "Rút bài hôm nay" ở trang chủ (thiết kế gốc):
 * chọn chủ đề → hít thở 5 giây → xòe 12 lá → chạm 1 lá → lật và hiện thông điệp.
 */
export function HomeDraw({ topics, oneCardSpread, initialTopic }: { topics: TopicOption[]; oneCardSpread: string; initialTopic: string }) {
  const [topicSlug, setTopicSlug] = useState(initialTopic);
  const [stage, setStage] = useState<"start" | "breath" | "arc" | "result">("start");
  const [count, setCount] = useState(BREATH_SECONDS);
  const [picked, setPicked] = useState<number | null>(null);
  const [reading, setReading] = useState<Reading | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needLogin, setNeedLogin] = useState(false);
  const [guestDone, setGuestDone] = useState(false);
  const [drawing, startDraw] = useTransition();

  // Đếm ngược hít thở. Dừng đúng khi rời bước "breath" hoặc component bị gỡ.
  useEffect(() => {
    if (stage !== "breath") return;
    let left = BREATH_SECONDS;
    const id = setInterval(() => {
      left -= 1;
      setCount(left);
      if (left <= 0) {
        clearInterval(id);
        setStage("arc");
      }
    }, 1000);
    return () => clearInterval(id);
  }, [stage]);

  function startBreath() {
    if (!canDraw()) return setNeedLogin(true);
    setNeedLogin(false);
    setCount(BREATH_SECONDS);
    setStage("breath");
  }

  function chooseTopic(slug: string) {
    setTopicSlug(slug);
    setReading(null);
    setPicked(null);
    setStage("start");
  }

  function pick(i: number) {
    setPicked(i);
    setError(null);
    startDraw(async () => {
      const [res] = await Promise.all([
        drawReadingAction({ spread: oneCardSpread, topic: topicSlug }),
        new Promise((r) => setTimeout(r, 1300)), // chờ hiệu ứng phát sáng + lật
      ]);
      if (!res.ok) {
        setPicked(null);
        if (res.needLogin) return setNeedLogin(true);
        return setError(res.error);
      }
      setReading(res.reading);
      setGuestDone(!!res.guest);
      setStage("result");
    });
  }

  const rc = reading?.cards[0];

  return (
    <div className="draw-panel">
      <div className="dp-label">✦ Rút bài hôm nay</div>
      <div className="topic-chips">
        {topics.map((t) => (
          <button key={t.slug} type="button" className={`chip${t.slug === topicSlug ? " on" : ""}`} onClick={() => chooseTopic(t.slug)} aria-pressed={t.slug === topicSlug}>
            {t.icon} {t.name}
          </button>
        ))}
      </div>

      {(stage === "start" || stage === "breath") && (
        <div className="breath-screen">
          <div className="breath-ring">
            <div className="breath-n" aria-live="polite">
              {stage === "breath" ? count : BREATH_SECONDS}
            </div>
          </div>
          <div className="breath-label">Hít thở sâu và tập trung vào câu hỏi của bạn...</div>
          <div className="breath-bar">
            <div className="breath-prog" style={{ width: stage === "breath" ? `${((BREATH_SECONDS - count) / BREATH_SECONDS) * 100}%` : "0%" }} />
          </div>
          {stage === "start" && (
            <div className="mt-3 text-center">
              <button type="button" className="btn-main" style={{ fontSize: 12.5, padding: "10px 20px" }} onClick={startBreath}>
                ✨ Bắt đầu hành trình
              </button>
            </div>
          )}
        </div>
      )}

      {stage === "arc" && (
        <div>
          <div className="arc-title">Chạm vào lá bài bạn cảm thấy thu hút...</div>
          <ArcFan count={12} selected={picked} flipping={drawing} disabled={drawing} onPick={pick} />
          <button type="button" className="btn-draw-arc" disabled={drawing} onClick={() => pick(Math.floor(Math.random() * 12))}>
            {drawing ? "Đang lật bài…" : "🎴 Rút ngẫu nhiên"}
          </button>
        </div>
      )}

      {stage === "result" && rc && (
        <div className="flip-result">
          <div className="fr-ico" style={rc.reversed ? { transform: "rotate(180deg)" } : undefined}>
            {cardSymbol(rc.card)}
          </div>
          <div className="fr-name">
            {rc.card.nameEn} — {rc.card.nameVi}
          </div>
          <div className="fr-vi" style={{ marginBottom: 6 }}>
            ✦ {rc.card.nameVi} ✦
          </div>
          <p className="fr-msg">{rc.meaning}</p>
          <Link href="/dat-lich" className="fr-cta">
            Muốn xem sâu hơn? Đặt lịch Reader 1-1 →
          </Link>
        </div>
      )}
      {needLogin && <LoginNotice what="rút bài" trial={!hasLoginHint()} />}
      {guestDone && stage === "result" && <LoginNotice what="rút bài" trial />}
      {error && <p className="mt-2 text-center text-xs text-rose">{error}</p>}
    </div>
  );
}
