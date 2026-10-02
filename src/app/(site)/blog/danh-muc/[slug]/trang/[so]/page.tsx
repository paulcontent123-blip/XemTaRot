import { notFound, redirect } from "next/navigation";
import { BlogListing, blogPageCount } from "@/components/blog-listing";
import { PageHead } from "@/components/page-head";
import { getCategories, getPublishedPosts } from "@/lib/data/posts";
import { pageMetadata } from "@/lib/seo";

export const revalidate = 600;

export async function generateStaticParams() {
  const out: { slug: string; so: string }[] = [];
  for (const c of await getCategories()) {
    const pages = blogPageCount((await getPublishedPosts({ category: c.slug })).length);
    for (let i = 2; i <= pages; i++) out.push({ slug: c.slug, so: String(i) });
  }
  return out;
}

const pageNo = (so: string) => (/^\d{1,4}$/.test(so) ? Number(so) : 0);

export async function generateMetadata(props: PageProps<"/blog/danh-muc/[slug]/trang/[so]">) {
  const { slug, so } = await props.params;
  const category = (await getCategories()).find((c) => c.slug === slug);
  if (!category) return {};
  const n = pageNo(so);
  return pageMetadata({
    title: `${category.name} — Blog Tarot, trang ${n}`,
    description: category.description ?? `Các bài viết về ${category.name.toLowerCase()} trên blog Tarot.`,
    path: `/blog/danh-muc/${category.slug}/trang/${n}`,
  });
}

/** Trang 2, 3… của một danh mục blog (trang 1 là /blog/danh-muc/<slug>). */
export default async function CategoryPagedPage(props: PageProps<"/blog/danh-muc/[slug]/trang/[so]">) {
  const { slug, so } = await props.params;
  const n = pageNo(so);
  const categories = await getCategories();
  const category = categories.find((c) => c.slug === slug);
  if (!category || n < 1) notFound();
  if (n === 1) redirect(`/blog/danh-muc/${slug}`);
  const posts = await getPublishedPosts({ category: slug });
  if (n > blogPageCount(posts.length)) notFound();

  return (
    <>
      <PageHead
        crumbs={[
          { name: "Blog", href: "/blog" },
          { name: category.name, href: `/blog/danh-muc/${slug}` },
          { name: `Trang ${n}`, href: `/blog/danh-muc/${slug}/trang/${n}` },
        ]}
        label={`${category.icon} Blog`}
        title={category.name}
        intro={category.description}
      />
      <BlogListing posts={posts} categories={categories} page={n} base={`/blog/danh-muc/${slug}`} activeCategory={slug} />
    </>
  );
}
