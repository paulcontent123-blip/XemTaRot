import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHead } from "@/components/page-head";
import { ReadingResult } from "@/components/tarot/reading-result";
import { SpreadBoard } from "@/components/tarot/spread-board";
import { getSavedReading, resolveReading } from "@/lib/data/readings";
import { getSpreadBySlug, getTopicBySlug } from "@/lib/data/reference";

// Trang kết quả chia sẻ: không index (hàng nghìn trang gần giống nhau sẽ là nội dung mỏng).
export const metadata: Metadata = {
  title: "Kết quả bói bài Tarot",
  description: "Xem kết quả trải bài Tarot được chia sẻ và tự rút bài miễn phí.",
  robots: { index: false, follow: true },
};

export default async function SharedReadingPage(props: PageProps<"/ket-qua/[id]">) {
  const saved = await getSavedReading((await props.params).id);
  if (!saved) notFound();
  const [spread, topic] = await Promise.all([getSpreadBySlug(saved.spread), getTopicBySlug(saved.topic)]);
  if (!spread || !topic) notFound();

  const reading = await resolveReading(spread, topic, saved.cards);

  return (
    <>
      <PageHead
        crumbs={[{ name: "Kết quả bói bài", href: `/ket-qua/${saved.id}` }]}
        label={`${topic.icon} ${topic.fullName} · Rút ngày ${new Date(saved.createdAt).toLocaleDateString("vi-VN")}`}
        title="Kết Quả Trải Bài"
        accent={spread.name}
      />
      <section className="sec">
        <div className="panel">
          <SpreadBoard spread={spread} cards={reading.cards} />
        </div>
        <ReadingResult
          reading={reading}
          actions={
            <Link href={`/boi-bai-tarot/${topic.slug}`} className="btn-main" style={{ fontSize: 13, padding: "10px 22px" }}>
              🎴 Rút bài của bạn →
            </Link>
          }
        />
      </section>
    </>
  );
}
