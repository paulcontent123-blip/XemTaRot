import { notFound } from "next/navigation";
import { BlogListing } from "@/components/blog-listing";
import { PageHead } from "@/components/page-head";
import { getCategories, getPublishedPosts } from "@/lib/data/posts";
import { pageMetadata } from "@/lib/seo";

export const revalidate = 600;

export async function generateStaticParams() {
  return (await getCategories()).map((c) => ({ slug: c.slug }));
}

async function getCategory(slug: string) {
  return (await getCategories()).find((c) => c.slug === slug) ?? null;
}

export async function generateMetadata(props: PageProps<"/blog/danh-muc/[slug]">) {
  const category = await getCategory((await props.params).slug);
  if (!category) return {};
  return pageMetadata({
    title: `${category.name} — Blog Tarot`,
    description: category.description ?? `Các bài viết về ${category.name.toLowerCase()} trên blog Tarot.`,
    path: `/blog/danh-muc/${category.slug}`,
  });
}

export default async function CategoryPage(props: PageProps<"/blog/danh-muc/[slug]">) {
  const category = await getCategory((await props.params).slug);
  if (!category) notFound();
  const [posts, categories] = await Promise.all([getPublishedPosts({ category: category.slug }), getCategories()]);

  return (
    <>
      <PageHead
        crumbs={[
          { name: "Blog", href: "/blog" },
          { name: category.name, href: `/blog/danh-muc/${category.slug}` },
        ]}
        label={`${category.icon} Blog`}
        title={category.name}
        intro={category.description}
      />
      <BlogListing posts={posts} categories={categories} page={1} base={`/blog/danh-muc/${category.slug}`} activeCategory={category.slug} />
    </>
  );
}
