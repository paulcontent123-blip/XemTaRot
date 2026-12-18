import { BlogListing } from "@/components/blog-listing";
import { PageHead } from "@/components/page-head";
import { getCategories, getPublishedPosts } from "@/lib/data/posts";
import { seoPage } from "@/lib/seo-crm";

export const revalidate = 600;

export const generateMetadata = () => seoPage({
  title: "Blog Tarot — Kiến thức Tarot & tâm linh",
  description: "Kiến thức Tarot cho người mới, cách đọc bài, ý nghĩa các lá bài và chiêm tinh, chữa lành.",
  path: "/blog",
});

export default async function BlogPage() {
  const [posts, categories] = await Promise.all([getPublishedPosts(), getCategories()]);
  return (
    <>
      <PageHead crumbs={[{ name: "Blog", href: "/blog" }]} label="Blog" title="Kiến Thức" accent="Tarot & Tâm Linh" />
      <BlogListing posts={posts} categories={categories} page={1} base="/blog" />
    </>
  );
}
