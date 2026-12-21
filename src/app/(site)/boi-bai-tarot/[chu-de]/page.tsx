import { notFound } from "next/navigation";
import { InternalLinks } from "@/components/internal-links";
import { PageHead } from "@/components/page-head";
import { TarotReader } from "@/components/tarot/tarot-reader";
import { TopicGrid } from "@/components/topic-grid";
import { getReaderOptions, getSpreads, getTopicBySlug, getTopics } from "@/lib/data/reference";
import { pageMetadata } from "@/lib/seo";

export const dynamicParams = false;

export async function generateStaticParams() {
  return (await getTopics()).map((t) => ({ "chu-de": t.slug }));
}

export async function generateMetadata(props: PageProps<"/boi-bai-tarot/[chu-de]">) {
  const topic = await getTopicBySlug((await props.params)["chu-de"]);
  if (!topic) return {};
  return pageMetadata({ title: topic.metaTitle, description: topic.metaDescription, path: `/boi-bai-tarot/${topic.slug}` });
}

export default async function TopicPage(props: PageProps<"/boi-bai-tarot/[chu-de]">) {
  const topic = await getTopicBySlug((await props.params)["chu-de"]);
  if (!topic) notFound();
  const [options, topics, spreads] = await Promise.all([getReaderOptions(), getTopics(), getSpreads()]);

  // "Bói bài Tarot tình yêu" → tiêu đề + phần in nghiêng theo thiết kế gốc.
  const [title, accent] = splitAccent(topic.h1);

  return (
    <>
      <PageHead
        crumbs={[
          { name: "Bói bài Tarot", href: "/boi-bai-tarot" },
          { name: topic.fullName, href: `/boi-bai-tarot/${topic.slug}` },
        ]}
        label={topic.isPremium ? `${topic.icon} Chủ đề VIP · Dành cho thành viên VIP` : `${topic.icon} Xem bài miễn phí`}
        title={title}
        accent={accent}
        intro={topic.intro}
      />
      <section className="sec">
        <TarotReader {...options} key={topic.slug} initialSpread={topic.defaultSpreadSlug} initialTopic={topic.slug} lockTopic />
        {/* TODO(SEO): thêm nội dung dài cho từng chủ đề (hướng dẫn, câu hỏi thường gặp) để trang không bị mỏng. */}
        <TopicGrid topics={topics} exclude={topic.slug} title="Chủ đề khác" />
        <InternalLinks title="Tìm hiểu các kiểu trải bài" links={spreads.map((s) => ({ href: `/trai-bai/${s.slug}`, label: s.h1 }))} />
      </section>
    </>
  );
}

/** Tách 2 từ cuối của tiêu đề làm phần in nghiêng. */
function splitAccent(text: string): [string, string] {
  const words = text.split(" ");
  if (words.length < 4) return [text, ""];
  return [words.slice(0, -2).join(" "), words.slice(-2).join(" ")];
}
