import { notFound } from "next/navigation";
import { TestimonialGrid } from "@/components/home/testimonial-grid";
import { PageHead } from "@/components/page-head";
import { Pager } from "@/components/pager";
import { getTestimonials } from "@/lib/data/home";
import { pageMetadata } from "@/lib/seo";
import { pathPage, pathPageParams, paginate } from "@/lib/pagination";

export const revalidate = 600;

const PAGE_SIZE = 12;
const BASE = "/phan-hoi-khach-hang";

export async function generateStaticParams() {
  return pathPageParams(Math.max(1, Math.ceil((await getTestimonials()).length / PAGE_SIZE)));
}

export async function generateMetadata(props: PageProps<"/phan-hoi-khach-hang/[[...trang]]">) {
  const n = pathPage((await props.params).trang) ?? 1;
  return pageMetadata({
    title: n > 1 ? `Khách hàng nói gì về XemTarot — Trang ${n}` : "Khách hàng nói gì về XemTarot",
    description: "Phản hồi thật của khách hàng sau khi xem bài Tarot cùng AI và Reader tại XemTarot.",
    path: n > 1 ? `${BASE}/trang/${n}` : BASE,
  });
}

/** Tất cả phản hồi của khách (trang chủ chỉ hiện vài phản hồi nổi bật). Phân trang theo đường dẫn. */
export default async function TestimonialsPage(props: PageProps<"/phan-hoi-khach-hang/[[...trang]]">) {
  const n = pathPage((await props.params).trang);
  if (n === null) notFound();
  const pg = paginate(await getTestimonials(), n, PAGE_SIZE);
  if (n > pg.pages) notFound();

  return (
    <>
      <PageHead
        crumbs={[{ name: "Phản hồi khách hàng", href: BASE }, ...(n > 1 ? [{ name: `Trang ${n}`, href: `${BASE}/trang/${n}` }] : [])]}
        label="Phản hồi thật"
        title="Khách hàng"
        accent="chia sẻ gì?"
      />
      <section className="sec">
        <TestimonialGrid items={pg.rows} />
        <Pager page={pg.page} pages={pg.pages} total={pg.total} unit="phản hồi" href={(p) => (p > 1 ? `${BASE}/trang/${p}` : BASE)} />
      </section>
    </>
  );
}
