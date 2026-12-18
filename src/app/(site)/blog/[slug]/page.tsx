import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { InternalLinks } from "@/components/internal-links";
import { JsonLd } from "@/components/json-ld";
import { PageHead } from "@/components/page-head";
import { PostToc } from "@/components/post-toc";
import { getAllCards } from "@/lib/data/cards";
import { getCategories, getPostBySlug, getPublishedPosts, isThinPost } from "@/lib/data/posts";
import { renderPostContent } from "@/lib/post-html";
import { absoluteUrl } from "@/lib/seo";
import { seoPage } from "@/lib/seo-crm";
import { SITE } from "@/lib/site";

export const revalidate = 600;

export async function generateStaticParams() {
  return (await getPublishedPosts()).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata(props: PageProps<"/blog/[slug]">) {
  const post = await getPostBySlug((await props.params).slug);
  if (!post) return {};
  return seoPage({
    title: post.metaTitle ?? post.title,
    description: post.metaDescription ?? post.excerpt ?? post.title,
    path: `/blog/${post.slug}`,
    type: "article",
    noindex: isThinPost(post),
  });
}

export default async function PostPage(props: PageProps<"/blog/[slug]">) {
  const post = await getPostBySlug((await props.params).slug);
  if (!post) notFound();

  const [categories, cards] = await Promise.all([getCategories(), getAllCards()]);
  const category = categories.find((c) => c.slug === post.categorySlug);
  const relatedCards = cards.filter((c) => post.relatedCardSlugs.includes(c.slug));
  const path = `/blog/${post.slug}`;
  const { html, toc } = renderPostContent(post.content, post.contentFormat);

  return (
    <>
      <PageHead
        crumbs={[
          { name: "Blog", href: "/blog" },
          ...(category ? [{ name: category.name, href: `/blog/danh-muc/${category.slug}` }] : []),
          { name: post.title, href: path },
        ]}
        label={`${category ? `${category.icon} ${category.name} · ` : ""}${new Date(post.publishedAt).toLocaleDateString("vi-VN")}`}
        title={post.title}
        intro={post.excerpt}
      />
      <section className="sec" style={{ maxWidth: 820 }}>
        {post.coverUrl && <Image src={post.coverUrl} alt={post.title} width={1200} height={630} className="mb-8 rounded-[16px]" priority />}
        <PostToc items={toc} />
        {/* HTML đã qua sanitizePostHtml (chỉ thẻ/thuộc tính cho phép, ảnh chỉ từ Cloudinary của site). */}
        <article className="prose-post" dangerouslySetInnerHTML={{ __html: html }} />

        <InternalLinks
          title="Lá bài nhắc tới trong bài"
          links={relatedCards.map((c) => ({ href: `/y-nghia-la-bai/${c.slug}`, label: `Ý nghĩa lá ${c.nameEn}` }))}
        />

        <div className="upsell mt-10">
          <div>
            <div className="text-[12.5px] font-semibold text-ora">Muốn nghe thông điệp dành riêng cho bạn?</div>
            <div className="text-xs text-muted">Rút bài Tarot miễn phí theo chủ đề bạn đang quan tâm.</div>
          </div>
          <Link href="/boi-bai-tarot" className="btn-main" style={{ fontSize: 12, padding: "9px 16px", whiteSpace: "nowrap" }}>
            🎴 Rút bài ngay
          </Link>
        </div>
      </section>

      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Article",
          headline: post.title,
          description: post.metaDescription ?? post.excerpt ?? undefined,
          image: post.coverUrl ?? undefined,
          datePublished: post.publishedAt,
          dateModified: post.updatedAt,
          mainEntityOfPage: absoluteUrl(path),
          publisher: { "@type": "Organization", name: SITE.name, url: SITE.url },
          inLanguage: "vi",
        }}
      />
    </>
  );
}
