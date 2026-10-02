import Link from "next/link";
import { cardSymbol } from "@/lib/tarot/symbol";
import type { Reading } from "@/lib/tarot/reading";

/** Hộp kết quả trải bài (thiết kế gốc: "✨ KẾT QUẢ TRẢI BÀI"). Dùng ở công cụ rút bài và trang /ket-qua. */
export function ReadingResult({ reading, actions }: { reading: Reading; actions?: React.ReactNode }) {
  return (
    <div className="result-box">
      <div className="result-title">✨ KẾT QUẢ TRẢI BÀI · {reading.spread.name.toUpperCase()}</div>
      <div className="result-grid">
        {reading.cards.map((rc, i) => (
          <article key={rc.card.slug} className="result-card">
            <div className="result-pos">
              {reading.cards.length > 1 ? `${i + 1}. ` : ""}
              {rc.position.name}
            </div>
            <div className="result-ico" style={rc.reversed ? { transform: "rotate(180deg)" } : undefined}>
              {cardSymbol(rc.card)}
            </div>
            <h3 className="result-name">{rc.card.nameEn}</h3>
            <div className="result-vi">
              {rc.card.nameVi}
              {rc.reversed && <span className="tag-rev">Ngược</span>}
            </div>
            <p className="result-msg">{rc.meaning}</p>
            <Link href={`/y-nghia-la-bai/${rc.card.slug}`} className="result-link">
              Xem ý nghĩa đầy đủ →
            </Link>
          </article>
        ))}
      </div>
      <div className="result-summary">
        🔮 <strong>Thông điệp tổng hợp:</strong>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          {reading.summary.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>
      {actions}
    </div>
  );
}
