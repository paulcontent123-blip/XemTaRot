import "server-only";
import { cache } from "react";
import { db, unwrap } from "@/lib/supabase/server";
import { plainTextLength, type PostFormat } from "@/lib/post-html";
import type { Tables } from "@/lib/supabase/database.types";

export type Category = { slug: string; name: string; icon: string; description: string | null };

export type Post = {
  slug: string;
  title: string;
  excerpt: string | null;
  content: string;
  contentFormat: PostFormat;
  coverUrl: string | null;
  categorySlug: string | null;
  relatedCardSlugs: string[];
  metaTitle: string | null;
  metaDescription: string | null;
  publishedAt: string;
  updatedAt: string;
};

function fromRow(r: Tables<"posts">): Post {
  return {
    slug: r.slug,
    title: r.title,
    excerpt: r.excerpt,
    content: r.content,
    contentFormat: r.content_format as PostFormat,
    coverUrl: r.cover_url,
    categorySlug: r.category_slug,
    relatedCardSlugs: r.related_card_slugs,
    metaTitle: r.meta_title,
    metaDescription: r.meta_description,
    // RLS chỉ trả về bài đã published, nên published_at luôn có giá trị.
    publishedAt: r.published_at!,
    updatedAt: r.updated_at,
  };
}

/** Bài quá ngắn (mới có tóm tắt) là nội dung mỏng: noindex và không đưa vào sitemap cho tới khi viết đủ. */
export const MIN_INDEXABLE_CHARS = 600;
export function isThinPost(post: Pick<Post, "content" | "contentFormat">) {
  return plainTextLength(post.content, post.contentFormat) < MIN_INDEXABLE_CHARS;
}

// RLS chỉ trả về bài status = 'published' và published_at <= now().
export async function getPublishedPosts(opts: { category?: string; cardSlug?: string; limit?: number } = {}) {
  let q = db().from("posts").select("*").order("published_at", { ascending: false });
  if (opts.category) q = q.eq("category_slug", opts.category);
  if (opts.cardSlug) q = q.contains("related_card_slugs", [opts.cardSlug]);
  if (opts.limit) q = q.limit(opts.limit);
  return unwrap(await q, "bảng posts").map(fromRow);
}

export const getPostBySlug = cache(async (slug: string) => {
  const row = unwrap(await db().from("posts").select("*").eq("slug", slug).maybeSingle(), "bài viết");
  return row ? fromRow(row) : null;
});

export const getCategories = cache(async (): Promise<Category[]> => {
  return unwrap(await db().from("categories").select("slug, name, icon, description").order("name"), "bảng categories");
});
