import type { MetadataRoute } from "next";
import { blogPageCount } from "@/components/blog-listing";
import { getAllCards, getCardSlugsWithContent } from "@/lib/data/cards";
import { getCategories, getPublishedPosts, isThinPost } from "@/lib/data/posts";
import { getSpreads, getTopics } from "@/lib/data/reference";
import { absoluteUrl } from "@/lib/seo";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [cards, withContent, posts, categories, topics, spreads] = await Promise.all([
    getAllCards(),
    getCardSlugsWithContent(),
    getPublishedPosts(),
    getCategories(),
    getTopics(),
    getSpreads(),
  ]);

  const page = (path: string, priority: number, lastModified?: string): MetadataRoute.Sitemap[number] => ({
    url: absoluteUrl(path),
    priority,
    ...(lastModified ? { lastModified } : {}),
  });

  return [
    page("/", 1),
    page("/boi-bai-tarot", 0.9),
    ...topics.map((t) => page(`/boi-bai-tarot/${t.slug}`, 0.9)),
    page("/trai-bai", 0.7),
    ...spreads.map((s) => page(`/trai-bai/${s.slug}`, 0.7)),
    page("/y-nghia-la-bai", 0.8),
    // Chỉ đưa vào sitemap những lá đã có nội dung (lá chưa có nội dung đang noindex).
    ...cards.filter((c) => withContent.has(c.slug)).map((c) => page(`/y-nghia-la-bai/${c.slug}`, 0.8)),
    page("/blog", 0.6),
    page("/doi-ngu-reader", 0.7),
    page("/phan-hoi-khach-hang", 0.5),
    ...Array.from({ length: blogPageCount(posts.length) - 1 }, (_, i) => page(`/blog/trang/${i + 2}`, 0.4)),
    ...categories.map((c) => page(`/blog/danh-muc/${c.slug}`, 0.5)),
    ...posts.filter((p) => !isThinPost(p)).map((p) => page(`/blog/${p.slug}`, 0.6, p.updatedAt)),
    page("/ai-tarot", 0.5),
    page("/dat-lich", 0.7),
    page("/qua-tang", 0.6),
    page("/hop-tac", 0.5),
    page("/lien-he", 0.3),
  ];
}
