import { cardSymbol } from "@/lib/tarot/symbol";
import type { ReadingCard } from "@/lib/tarot/reading";
import type { SpreadOption } from "@/lib/tarot/types";

/**
 * Các khung lá bài theo vị trí của kiểu trải (thiết kế gốc: .card-slot-frame; Celtic Cross: .celtic-grid).
 * Chưa rút → mặt sau 🂠. Đã rút → ký hiệu + tên lá.
 */
export function SpreadBoard({ spread, cards, filled = 0 }: { spread: SpreadOption; cards?: ReadingCard[] | null; /** Số ô đã được chọn lá (úp) nhưng chưa lật. */ filled?: number }) {
  const slot = (i: number) => {
    const rc = cards?.[i];
    return (
      <div className={`card-slot-frame${rc ? " flipped" : i < filled ? " picked" : ""}`} style={rc ? { animationDelay: `${i * 90}ms` } : undefined}>
        {rc ? (
          <span className={`slot-face${rc.reversed ? " reversed" : ""}`}>
            <span className="slot-face-ico">{cardSymbol(rc.card)}</span>
            <span className="slot-face-name">{rc.card.nameEn}</span>
          </span>
        ) : (
          <span className="card-slot-back" aria-hidden>
            🂠
          </span>
        )}
      </div>
    );
  };

  if (spread.layout === "grid") {
    return (
      <>
        <div className="sec-label text-center">Sơ đồ {spread.name}</div>
        <div className="celtic-grid" style={{ gridTemplateColumns: `repeat(${spread.gridCols ?? 5}, auto)` }}>
          {spread.positions.map((p, i) => (
            <div
              key={i}
              className={p.crossing ? "celtic-cross" : "card-slot"}
              style={{ gridColumn: p.col ?? undefined, gridRow: p.row ?? undefined }}
              title={`${i + 1}. ${p.name}`}
            >
              {slot(i)}
              {!p.crossing && <span className="card-slot-label">{i + 1}. {p.name}</span>}
            </div>
          ))}
        </div>
      </>
    );
  }

  return (
    <div className="card-slots">
      {spread.positions.map((p, i) => (
        <div key={i} className="card-slot">
          {slot(i)}
          <span className="card-slot-label">{p.name}</span>
        </div>
      ))}
    </div>
  );
}
