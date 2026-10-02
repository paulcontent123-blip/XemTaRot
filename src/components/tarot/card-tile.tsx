import Image from "next/image";
import Link from "next/link";
import { cardSymbol } from "@/lib/tarot/symbol";
import type { TarotCard } from "@/lib/tarot/types";

/** Mặt lá bài: ảnh (cards.image_url) nếu có, không thì ký hiệu + tên tiếng Anh. */
export function CardFace({ card, className = "" }: { card: TarotCard; className?: string }) {
  return (
    <div className={`card-tile-face ${className}`}>
      {card.imageUrl ? (
        <Image src={card.imageUrl} alt={card.nameEn} fill sizes="160px" className="object-cover" />
      ) : (
        <>
          <span className="card-tile-ico">{cardSymbol(card)}</span>
          <span className="card-tile-en">{card.nameEn}</span>
        </>
      )}
    </div>
  );
}

/** Thẻ lá bài có link sang trang ý nghĩa (lưới 78 lá, lá liên quan…). */
export function CardTile({ card }: { card: TarotCard }) {
  return (
    <Link href={`/y-nghia-la-bai/${card.slug}`} className="card-tile">
      <CardFace card={card} />
      <span className="card-tile-vi">{card.nameVi}</span>
    </Link>
  );
}
