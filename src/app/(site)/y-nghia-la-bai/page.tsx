import { PageHead } from "@/components/page-head";
import { CardTile } from "@/components/tarot/card-tile";
import { getAllCards } from "@/lib/data/cards";
import { getSuits } from "@/lib/data/reference";
import { seoPage } from "@/lib/seo-crm";
import type { TarotCard } from "@/lib/tarot/types";

export const generateMetadata = () => seoPage({
  title: "Ý nghĩa 78 lá bài Tarot",
  description:
    "Tra cứu ý nghĩa 78 lá bài Tarot: 22 lá Ẩn Chính và 56 lá Ẩn Phụ (Gậy, Cốc, Kiếm, Tiền) theo tình yêu, công việc, tài chính, sức khỏe.",
  path: "/y-nghia-la-bai",
});

export default async function CardsIndexPage() {
  const [cards, suits] = await Promise.all([getAllCards(), getSuits()]);
  const groups: { id: string; label: string; title: string; desc: string; cards: TarotCard[] }[] = [
    {
      id: "an-chinh",
      label: "Major Arcana",
      title: "22 lá Ẩn Chính",
      desc: "Những bài học lớn và bước ngoặt quan trọng trong cuộc đời.",
      cards: cards.filter((c) => c.arcana === "major"),
    },
    ...suits.map((suit) => ({
      id: `bo-${suit.key}`,
      label: `${suit.nameEn} · Nguyên tố ${suit.element}`,
      title: `Bộ ${suit.nameVi}`,
      desc: `Nói về ${suit.theme}.`,
      cards: cards.filter((c) => c.suit?.key === suit.key),
    })),
  ];

  return (
    <>
      <PageHead
        crumbs={[{ name: "Ý nghĩa lá bài", href: "/y-nghia-la-bai" }]}
        label="Tra cứu"
        title={`Ý Nghĩa ${cards.length} Lá Bài`}
        accent="Tarot"
        intro="Bộ Tarot gồm 22 lá Ẩn Chính nói về những bài học lớn và 56 lá Ẩn Phụ chia thành 4 bộ, phản ánh chuyện đời thường."
      />
      <section className="sec">
        <nav aria-label="Nhóm lá bài" className="pill-links mb-10">
          {groups.map((g) => (
            <a key={g.id} href={`#${g.id}`} className="pill">
              {g.title}
            </a>
          ))}
        </nav>
        {groups.map((g) => (
          <section key={g.id} id={g.id} className="mb-12 scroll-mt-20">
            <div className="sec-label">{g.label}</div>
            <h2 className="sec-h" style={{ fontSize: 26 }}>
              {g.title} <b>({g.cards.length} lá)</b>
            </h2>
            <p className="sec-p">{g.desc}</p>
            <div className="card-grid">
              {g.cards.map((c) => (
                <CardTile key={c.slug} card={c} />
              ))}
            </div>
          </section>
        ))}
      </section>
    </>
  );
}
