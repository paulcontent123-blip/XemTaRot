"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { LoginNotice } from "@/components/login-notice";
import { canDraw, hasLoginHint } from "@/lib/login-hint";
import { drawReadingAction, shareReadingAction, topicAccessAction } from "@/lib/actions/reading";
import type { Reading } from "@/lib/tarot/reading";
import type { ReaderOptions } from "@/lib/tarot/types";
import { DeckFan } from "./deck-fan";
import { ReadingResult } from "./reading-result";
import { SpreadBoard } from "./spread-board";

type Props = ReaderOptions & {
  initialSpread: string;
  initialTopic: string;
  /** Trang đã cố định chủ đề theo URL → nút chủ đề thành link sang trang chủ đề khác. */
  lockTopic?: boolean;
  /** Trang đã cố định kiểu trải theo URL → nút kiểu trải thành link sang trang trải bài khác. */
  lockSpread?: boolean;
};

/** Công cụ rút bài (thiết kế gốc trang "Xem Bài Free"): cột chủ đề + kiểu trải · khung bài · kết quả. */
export function TarotReader({ topics, spreads, initialSpread, initialTopic, lockTopic, lockSpread }: Props) {
  const [spreadSlug, setSpreadSlug] = useState(initialSpread);
  const [topicSlug, setTopicSlug] = useState(initialTopic);
  const [reading, setReading] = useState<Reading | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  // Vị trí (0–77) các lá người dùng đã chạm chọn trên vòng cung, theo thứ tự → lần lượt vào các ô của kiểu trải.
  const [picks, setPicks] = useState<number[]>([]);
  const [shuffleKey, setShuffleKey] = useState(0);
  const [dealing, setDealing] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [needLogin, setNeedLogin] = useState(false);
  const [guestDone, setGuestDone] = useState(false);
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const [drawing, startDraw] = useTransition();
  const [sharing, startShare] = useTransition();

  // Chủ đề VIP: trang công khai là HTML tĩnh nên quyền truy cập được hỏi server sau khi tải trang (null = đang kiểm tra).
  const [access, setAccess] = useState<{ topic: string; loggedIn: boolean; allowed: boolean } | null>(null);

  const spread = spreads.find((s) => s.slug === spreadSlug) ?? spreads[0];
  const count = spread.positions.length;
  const topic = topics.find((t) => t.slug === topicSlug);
  const isVipTopic = !!topic?.isPremium;
  const checked = access?.topic === topicSlug ? access : null;
  const locked = isVipTopic && !checked?.allowed;

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    if (!isVipTopic) return;
    let live = true;
    topicAccessAction(topicSlug).then((r) => live && setAccess({ topic: topicSlug, ...r }));
    return () => {
      live = false;
    };
  }, [isVipTopic, topicSlug]);

  function reset() {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setDealing(false);
    setReading(null);
    setSavedId(null);
    setPicks([]);
    setShuffleKey((k) => k + 1);
    setShareMsg(null);
    setError(null);
  }

  function choose(kind: "topic" | "spread", slug: string) {
    reset();
    if (kind === "topic") setTopicSlug(slug);
    else setSpreadSlug(slug);
  }

  /** Gọi server rút bài (server chia ngẫu nhiên, không trùng) rồi lật các ô đã chọn. */
  function reveal() {
    setError(null);
    setShareMsg(null);
    startDraw(async () => {
      const [res] = await Promise.all([
        drawReadingAction({ spread: spreadSlug, topic: topicSlug }),
        new Promise((r) => setTimeout(r, 700)), // để người xem kịp thấy các lá đã chọn nằm vào ô
      ]);
      setDealing(false);
      if (!res.ok) {
        setPicks([]);
        if (res.needVip) return setAccess({ topic: topicSlug, loggedIn: !res.needLogin, allowed: false });
        if (res.needLogin) return setNeedLogin(true);
        return setError(res.error);
      }
      setReading(res.reading);
      setSavedId(res.savedId ?? null);
      setGuestDone(!!res.guest);
    });
  }

  /** Chạm một lá trên vòng cung → lá đó vào ô kế tiếp; đủ số lá thì lật bài. */
  function pick(index: number) {
    if (drawing || dealing || reading || picks.includes(index) || picks.length >= count) return;
    if (!canDraw()) return setNeedLogin(true);
    setNeedLogin(false);
    const next = [...picks, index];
    setPicks(next);
    if (next.length === count) reveal();
  }

  /** Nút "Rút N lá ngay": máy chọn ngẫu nhiên các lá còn lại, lần lượt từng lá cho giống thật. */
  function autoPick() {
    if (drawing || dealing || reading) return;
    if (!canDraw()) return setNeedLogin(true);
    setNeedLogin(false);
    const remaining = Array.from({ length: 78 }, (_, i) => i).filter((i) => !picks.includes(i));
    const need = count - picks.length;
    const chosen: number[] = [];
    const buf = new Uint32Array(1);
    while (chosen.length < need) {
      crypto.getRandomValues(buf);
      const [idx] = remaining.splice(buf[0] % remaining.length, 1);
      chosen.push(idx);
    }
    setDealing(true);
    chosen.forEach((idx, n) => {
      timers.current.push(setTimeout(() => setPicks((p) => [...p, idx]), n * 260));
    });
    timers.current.push(setTimeout(reveal, chosen.length * 260));
  }

  /** Kết quả cần có id đã lưu mới chia sẻ / xuất PDF được: người đã đăng nhập đã có sẵn, khách thì lưu ngay lúc này. */
  async function ensureSaved(): Promise<string | null> {
    if (savedId) return savedId;
    if (!reading) return null;
    const res = await shareReadingAction({
      spread: reading.spread.slug,
      topic: reading.topicSlug,
      cards: reading.cards.map((c) => ({ slug: c.card.slug, reversed: c.reversed })),
    });
    if (!res.ok) {
      setShareMsg(res.error);
      return null;
    }
    const id = res.path.replace("/ket-qua/", "");
    setSavedId(id);
    return id;
  }

  function share() {
    startShare(async () => {
      const id = await ensureSaved();
      if (!id) return;
      const url = `${window.location.origin}/ket-qua/${id}`;
      if (navigator.share) {
        await navigator.share({ title: "Kết quả bói bài Tarot của tôi", url }).catch(() => {});
        setShareMsg(url);
      } else {
        await navigator.clipboard?.writeText(url).catch(() => {});
        setShareMsg(`Đã sao chép link: ${url}`);
      }
    });
  }

  /** Mở trang in "Nhật ký Năng lượng" (TechSpec 3.3) — trang tự gọi window.print() để lưu thành PDF. */
  function exportPdf() {
    const win = window.open("", "_blank"); // mở đồng bộ trong lúc bấm để không bị chặn popup
    startShare(async () => {
      const id = await ensureSaved();
      if (!id) return win?.close();
      if (win) win.location.href = `/nhat-ky/${id}`;
    });
  }

  return (
    <div className="grid items-start gap-7 lg:grid-cols-[260px_1fr]">
      <aside>
        <div className="side-box">
          <div className="side-box-title">CHỦ ĐỀ</div>
          <div className="flex flex-col gap-[7px]">
            {topics.map((t) => {
              const on = t.slug === topicSlug;
              const content = (
                <>
                  <span>{t.icon}</span>
                  <span>{t.fullName}</span>
                  {t.isPremium && <span className="ml-auto text-[10px] font-bold text-amb">👑 VIP</span>}
                </>
              );
              return lockTopic ? (
                <Link key={t.slug} href={`/boi-bai-tarot/${t.slug}`} className={`topic-btn${on ? " on" : ""}`} aria-current={on ? "page" : undefined}>
                  {content}
                </Link>
              ) : (
                <button key={t.slug} type="button" onClick={() => choose("topic", t.slug)} className={`topic-btn${on ? " on" : ""}`} aria-pressed={on}>
                  {content}
                </button>
              );
            })}
          </div>
        </div>
        <div className="side-box">
          <div className="side-box-title">TRẢI BÀI</div>
          <div className="flex flex-col gap-[7px]">
            {spreads.map((s) => {
              const on = s.slug === spreadSlug;
              const label = `${s.menuLabel}${s.isPremium ? " 🔒" : ""}`;
              return lockSpread ? (
                <Link key={s.slug} href={`/trai-bai/${s.slug}`} className={`sp-btn${on ? " sp-active" : ""}${s.isPremium ? " sp-premium" : ""}`} aria-current={on ? "page" : undefined}>
                  {label}
                </Link>
              ) : (
                <button key={s.slug} type="button" onClick={() => choose("spread", s.slug)} className={`sp-btn${on ? " sp-active" : ""}${s.isPremium ? " sp-premium" : ""}`} aria-pressed={on}>
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        {locked ? (
          <div className="panel">
            <div className="vip-lock">
              <div className="vip-lock-ico">🔒</div>
              <div className="vip-lock-title">
                {topic?.icon} {topic?.fullName} — Chủ đề VIP
              </div>
              {!checked ? (
                <p className="vip-lock-txt">Đang kiểm tra quyền truy cập…</p>
              ) : (
                <>
                  <p className="vip-lock-txt">
                    Chủ đề này dành riêng cho <strong>thành viên VIP</strong>, không nằm trong lượt rút miễn phí.
                    {!checked.loggedIn && " Hãy đăng nhập — nếu tài khoản của bạn đang là VIP, bạn sẽ rút bài được ngay."}
                  </p>
                  <ul className="vip-lock-list">
                    <li>✓ Rút bài không giới hạn ở các chủ đề VIP (Tarot năm, Tiền kiếp &amp; Nghiệp, Healing)</li>
                    <li>✓ Lời giải chuyên sâu theo từng chủ đề</li>
                    <li>✓ Lưu lịch sử và xuất Nhật ký Năng lượng PDF</li>
                    <li>✓ Ưu tiên đặt lịch xem bài 1-1 với Reader</li>
                  </ul>
                  <div className="flex flex-wrap justify-center gap-2.5">
                    {checked.loggedIn ? (
                      <Link href="/tai-khoan/goi" className="btn-main" style={{ fontSize: 13, padding: "11px 24px" }}>
                        👑 Nâng cấp gói VIP
                      </Link>
                    ) : (
                      <Link href="/dang-nhap" className="btn-main" style={{ fontSize: 13, padding: "11px 24px" }}>
                        Đăng nhập
                      </Link>
                    )}
                    <Link href="/dat-lich?goi=vip-nam" className="btn-ghost" style={{ fontSize: 13, padding: "10px 20px" }}>
                      Đặt lịch Reader VIP
                    </Link>
                  </div>
                  <p className="vip-lock-txt" style={{ marginTop: 14 }}>
                    Bạn vẫn có thể rút miễn phí ở các chủ đề có nhãn <strong>Miễn phí</strong> bên trái.
                  </p>
                </>
              )}
            </div>
          </div>
        ) : (
        <div className="panel">
          {!reading && (
            <>
              <div className="mb-1 text-xs text-muted">Hít thở sâu · Tập trung vào câu hỏi của bạn</div>
              <div className="mb-5 text-[11px] text-faint">
                {picks.length < count ? `Chạm vào ${count === 1 ? "lá bài" : `${count} lá bài`} bạn cảm thấy thu hút nhất (${picks.length}/${count})` : "Đang lật bài…"}
              </div>
              <DeckFan key={shuffleKey} count={count} picked={picks} disabled={drawing || dealing} onPick={pick} />
            </>
          )}

          <SpreadBoard spread={spread} cards={reading?.cards} filled={picks.length} />

          {reading ? (
            <div className="flex flex-wrap justify-center gap-2.5">
              <button type="button" onClick={reset} className="btn-ghost" style={{ padding: "10px 22px", fontSize: 13 }}>
                🔄 Rút lại
              </button>
              <button type="button" onClick={exportPdf} disabled={sharing} className="btn-ghost" style={{ padding: "10px 22px", fontSize: 13 }}>
                📄 Xuất PDF
              </button>
              <button type="button" onClick={share} disabled={sharing} className="btn-main" style={{ padding: "11px 24px", fontSize: 13 }}>
                {sharing ? "Đang xử lý…" : "↗ Chia sẻ kết quả"}
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap justify-center gap-2.5">
              <button type="button" onClick={autoPick} disabled={drawing || dealing} className="btn-main" style={{ fontSize: 13, padding: "12px 28px" }}>
                {drawing || dealing ? "Đang rút bài…" : `🎴 Rút ${picks.length ? count - picks.length : count} lá ngay`}
              </button>
              <button type="button" onClick={reset} disabled={drawing || dealing} className="btn-ghost" style={{ fontSize: 13, padding: "10px 20px" }}>
                {picks.length ? "↩ Bỏ tất cả lá đã chọn" : "🔀 Xáo bài"}
              </button>
            </div>
          )}
          {shareMsg && <p className="mt-3 break-all text-xs text-muted">{shareMsg}</p>}
          {needLogin && <LoginNotice what="rút bài" trial={!hasLoginHint()} />}
          {guestDone && reading && <LoginNotice what="rút bài" trial />}
          {error && <p className="mt-3 text-sm text-rose">{error}</p>}
        </div>
        )}

        {reading && !locked && <ReadingResult reading={reading} />}

        <div className="upsell">
          <div>
            <div className="text-[12.5px] font-semibold text-ora">Muốn xem sâu hơn?</div>
            <div className="text-xs text-muted">
              Rút bài free chỉ cho góc nhìn tổng quan. Đặt lịch 1-1 với Reader để được phân tích chuyên sâu theo tình huống riêng của bạn.
            </div>
          </div>
          <Link href="/dat-lich" className="btn-main" style={{ fontSize: 12, padding: "9px 16px", whiteSpace: "nowrap" }}>
            Đặt lịch Reader
          </Link>
        </div>
      </div>
    </div>
  );
}
