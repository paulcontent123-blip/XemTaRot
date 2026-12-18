import { PageHead } from "@/components/page-head";
import { TarotReader } from "@/components/tarot/tarot-reader";
import { TopicGrid } from "@/components/topic-grid";
import { getDefaultTopic, getReaderOptions, getTopics } from "@/lib/data/reference";
import { seoPage } from "@/lib/seo-crm";

export const generateMetadata = () => seoPage({
  title: "Bói bài Tarot miễn phí — Rút bài online",
  description:
    "Rút bài Tarot online miễn phí: chọn chủ đề, chọn kiểu trải 1 lá, 3 lá, 5 lá hoặc Celtic Cross và nhận luận giải cho từng lá.",
  path: "/boi-bai-tarot",
});

export default async function BoiBaiPage() {
  const [options, topics, defaultTopic] = await Promise.all([
    getReaderOptions(),
    getTopics(),
    getDefaultTopic(),
  ]);

  return (
    <>
      <PageHead
        crumbs={[{ name: "Bói bài Tarot", href: "/boi-bai-tarot" }]}
        label="Xem bài miễn phí"
        title="Rút Bài Tarot"
        accent="Hôm Nay"
        intro="Chọn chủ đề và kiểu trải bài, tập trung vào câu hỏi của bạn rồi rút bài."
      />
      <section className="sec">
        <TarotReader {...options} initialSpread={defaultTopic.defaultSpreadSlug} initialTopic={defaultTopic.slug} />
        <TopicGrid topics={topics} />
      </section>
    </>
  );
}
