import { notFound, redirect } from "next/navigation";
import { BlogListing, blogPageCount } from "@/components/blog-listing";
import { PageHead } from "@/components/page-head";
import { getCategories, getPublishedPosts } from "@/lib/data/posts";
import { pageMetadata } from "@/lib/seo";

export const revalidate = 600;

export async function generateStaticParams() {
  const pages = blogPageCount((await getPublishedPosts()).length);
  return Array.from({ length: Math.max(0, pages - 1) }, (_, i) => ({ so: String(i + 2) }));
}

const pageNo = (so: string) => (/^\d{1,4}$/.test(so) ? Number(so) : 0);

export async function generateMetadata(props: PageProps<"/blog/trang/[so]">) {
  const n = pageNo((await props.params).so);
  return pageMetadata({
    title: `Blog Tarot — Trang ${n}`,
    description: "Kiến thức Tarot cho người mới, cách đọc bài, ý nghĩa các lá bài và chiêm tinh, chữa lành.",
    path: `/blog/trang/${n}`,
  });
}

/** Trang 2, 3… của blog (trang 1 là /blog). */
export default async function BlogPagedPage(props: PageProps<"/blog/trang/[so]">) {
  const n = pageNo((await props.params).so);
  if (n < 1) notFound();
  if (n === 1) redirect("/blog");
  const [posts, categories] = await Promise.all([getPublishedPosts(), getCategories()]);
  if (n > blogPageCount(posts.length)) notFound();
  return (
    <>
      <PageHead crumbs={[{ name: "Blog", href: "/blog" }, { name: `Trang ${n}`, href: `/blog/trang/${n}` }]} label="Blog" title="Kiến Thức" accent="Tarot & Tâm Linh" />
      <BlogListing posts={posts} categories={categories} page={n} base="/blog" />
    </>
  );
}
