import { notFound } from "next/navigation";
import { ReaderGrid } from "@/components/home/reader-grid";
import { PageHead } from "@/components/page-head";
import { Pager } from "@/components/pager";
import { getReaders } from "@/lib/data/home";
import { pageMetadata } from "@/lib/seo";
import { pathPage, pathPageParams, paginate } from "@/lib/pagination";

export const revalidate = 600;

const PAGE_SIZE = 12;
const BASE = "/doi-ngu-reader";

/** Reader xếp theo điểm đánh giá giảm dần, rồi theo số đánh giá. */
async function sortedReaders() {
  return (await getReaders()).toSorted((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
}

export async function generateStaticParams() {
  return pathPageParams(Math.max(1, Math.ceil((await sortedReaders()).length / PAGE_SIZE)));
}

export async function generateMetadata(props: PageProps<"/doi-ngu-reader/[[...trang]]">) {
  const n = pathPage((await props.params).trang) ?? 1;
  return pageMetadata({
    title: n > 1 ? `Đội ngũ Reader Tarot — Trang ${n}` : "Đội ngũ Reader Tarot",
    description: "Các Reader Tarot được XemTarot sát hạch: chuyên môn, điểm đánh giá thật từ khách hàng và lịch xem bài 1-1.",
    path: n > 1 ? `${BASE}/trang/${n}` : BASE,
  });
}

/** Danh sách đầy đủ Reader (trang chủ chỉ hiện nhóm nổi bật). Phân trang theo đường dẫn: /doi-ngu-reader, /doi-ngu-reader/trang/2… */
export default async function ReadersPage(props: PageProps<"/doi-ngu-reader/[[...trang]]">) {
  const n = pathPage((await props.params).trang);
  if (n === null) notFound();
  const readers = await sortedReaders();
  const pg = paginate(readers, n, PAGE_SIZE);
  if (n > pg.pages) notFound();

  return (
    <>
      <PageHead
        crumbs={[{ name: "Reader", href: BASE }, ...(n > 1 ? [{ name: `Trang ${n}`, href: `${BASE}/trang/${n}` }] : [])]}
        label="Đội ngũ Reader"
        title="Reader"
        accent="Tarot"
        intro="Chọn Reader hợp năng lượng với bạn. Điểm đánh giá được tính từ phản hồi thật của khách sau mỗi buổi xem."
      />
      <section className="sec">
        <ReaderGrid readers={pg.rows} />
        <Pager page={pg.page} pages={pg.pages} total={pg.total} unit="Reader" href={(p) => (p > 1 ? `${BASE}/trang/${p}` : BASE)} />
      </section>
    </>
  );
}
