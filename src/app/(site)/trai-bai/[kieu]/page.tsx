import { notFound } from "next/navigation";
import { InternalLinks } from "@/components/internal-links";
import { PageHead } from "@/components/page-head";
import { TarotReader } from "@/components/tarot/tarot-reader";
import { getDefaultTopic, getReaderOptions, getSpreadBySlug, getSpreads } from "@/lib/data/reference";
import { pageMetadata } from "@/lib/seo";

export const dynamicParams = false;

export async function generateStaticParams() {
  return (await getSpreads()).map((s) => ({ kieu: s.slug }));
}

export async function generateMetadata(props: PageProps<"/trai-bai/[kieu]">) {
  const spread = await getSpreadBySlug((await props.params).kieu);
  if (!spread) return {};
  return pageMetadata({ title: spread.h1, description: spread.metaDescription, path: `/trai-bai/${spread.slug}` });
}

export default async function SpreadPage(props: PageProps<"/trai-bai/[kieu]">) {
  const spread = await getSpreadBySlug((await props.params).kieu);
  if (!spread) notFound();
  const [options, spreads, defaultTopic] = await Promise.all([getReaderOptions(), getSpreads(), getDefaultTopic()]);

  return (
    <>
      <PageHead
        crumbs={[
          { name: "Trải bài", href: "/trai-bai" },
          { name: spread.name, href: `/trai-bai/${spread.slug}` },
        ]}
        label={`Trải bài · ${spread.positions.length} lá`}
        title={spread.h1}
        intro={spread.description}
      />
      <section className="sec">
        <TarotReader {...options} key={spread.slug} initialSpread={spread.slug} initialTopic={defaultTopic.slug} lockSpread />

        <div className="mt-10">
          <div className="sec-label">Ý nghĩa các vị trí</div>
          <h2 className="sec-h" style={{ fontSize: 26 }}>
            {spread.positions.length} vị trí trong <b>{spread.name}</b>
          </h2>
          <ol className="mt-4 grid gap-3 md:grid-cols-2">
            {spread.positions.map((p) => (
              <li key={p.no} className="ci-box" style={{ marginBottom: 0 }}>
                <div className="ci-title" style={{ marginBottom: 4 }}>
                  <span className="text-ora">{p.no}.</span> {p.name}
                </div>
                <p className="text-[12.5px] text-muted">
                  {p.meaning}
                  {p.crossing && " (lá này đặt nằm ngang, đè lên lá số 1)"}
                </p>
              </li>
            ))}
          </ol>
        </div>

        <InternalLinks
          title="Kiểu trải bài khác"
          links={spreads.filter((s) => s.slug !== spread.slug).map((s) => ({ href: `/trai-bai/${s.slug}`, label: s.h1 }))}
        />
      </section>
    </>
  );
}
