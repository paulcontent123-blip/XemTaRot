"use client";

const FACES = ["🌟", "🌙", "✨", "🔮", "⭐", "🌸", "💫", "🎴", "🌺", "🌼", "🍀", "💎", "🌊", "🔥", "🌈", "🎭", "🦋", "🌻", "🌷", "🌹", "💜", "☀️"];

/**
 * Xòe bài vòng cung (thiết kế gốc). Chỉ là hiệu ứng chọn lá: lá thật do server rút ngẫu nhiên.
 * Mỗi lá xoay quanh một tâm nằm dưới đáy khung (transform-origin trong .arc-card).
 */
export function ArcFan({
  count,
  spread = 80,
  selected,
  flipping,
  disabled,
  onPick,
}: {
  count: number;
  spread?: number;
  selected: number | null;
  flipping: boolean;
  disabled?: boolean;
  onPick: (index: number) => void;
}) {
  return (
    <div className="arc-container" role="group" aria-label="Chọn một lá bài">
      {Array.from({ length: count }, (_, i) => {
        const angle = -spread / 2 + (spread / Math.max(count - 1, 1)) * i;
        const isSel = selected === i;
        return (
          <button
            key={i}
            type="button"
            disabled={disabled}
            onClick={() => onPick(i)}
            className={`arc-card${isSel ? " selected" : ""}${isSel && flipping ? " flipping" : ""}`}
            style={{ transform: `rotate(${angle}deg)${isSel ? " translateY(-14px)" : ""}`, zIndex: isSel ? 50 : i }}
            aria-label={`Lá bài số ${i + 1}`}
          >
            <span className="card-face">{FACES[i % FACES.length]}</span>
          </button>
        );
      })}
    </div>
  );
}
