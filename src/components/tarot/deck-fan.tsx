"use client";

import { useEffect, useRef, useState } from "react";

const CARD_W = 38;
const CARD_H = 62;
const RADIUS = 380; // bán kính vòng cung (px)
const SPREAD_DEG = 90; // góc xòe của cả bộ
const BOX_W = 620;
const BOX_H = 200;

/**
 * Xòe cả bộ bài (78 lá úp) thành một vòng cung, người dùng chạm để chọn từng lá.
 * Chỉ là "vị trí" của lá úp: lá nào nằm ở vị trí nào do server chia ngẫu nhiên khi rút, nên mặt lá không bao giờ lộ ra ở đây.
 * Lá đã chọn biến mất khỏi vòng cung (bay xuống ô của kiểu trải).
 */
export function DeckFan({
  count,
  picked,
  disabled,
  onPick,
}: {
  count: number;
  picked: readonly number[];
  disabled?: boolean;
  onPick: (index: number) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [open, setOpen] = useState(false);

  // Thu nhỏ vòng cung vừa bề rộng khung (điện thoại).
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const fit = () => setScale(Math.min(1, el.clientWidth / BOX_W));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Bài bắt đầu gom lại rồi xòe ra. Muốn xáo lại: cha remount component này bằng `key`.
  useEffect(() => {
    const id = setTimeout(() => setOpen(true), 50);
    return () => clearTimeout(id);
  }, []);

  const taken = new Set(picked);

  return (
    <div ref={wrap} className="deck-wrap" style={{ height: BOX_H * scale }}>
      <div className="deck-fan" role="group" aria-label={`Chọn ${count} lá bài trong bộ 78 lá`} style={{ width: BOX_W, height: BOX_H, transform: `scale(${scale})` }}>
        {Array.from({ length: 78 }, (_, i) => {
          const angle = -SPREAD_DEG / 2 + (SPREAD_DEG / 77) * i;
          const isTaken = taken.has(i);
          return (
            <button
              key={i}
              type="button"
              disabled={disabled || isTaken || picked.length >= count}
              onClick={() => onPick(i)}
              className={`deck-card${isTaken ? " taken" : ""}`}
              style={{
                width: CARD_W,
                height: CARD_H,
                marginLeft: -CARD_W / 2,
                transformOrigin: `50% ${RADIUS}px`,
                transform: `rotate(${open ? angle : 0}deg)`,
                transitionDelay: open ? `${i * 4}ms` : "0ms",
                zIndex: i,
              }}
              aria-label={`Lá bài số ${i + 1}`}
              tabIndex={isTaken ? -1 : 0}
            />
          );
        })}
      </div>
    </div>
  );
}
