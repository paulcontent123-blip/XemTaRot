import Link from "next/link";
import { BlogGrid } from "@/components/blog-grid";
import { Pager } from "@/components/pager";
import type { Category, Post } from "@/lib/data/posts";
import { paginate } from "@/lib/pagination";

export const BLOG_PAGE_SIZE = 7; // 1 bài lớn + 6 bài nhỏ, vừa bố cục lưới blog

/** Số trang của một danh sách bài (dùng cho generateStaticParams). */
export const blogPageCount = (total: number) => Math.max(1, Math.ceil(total / BLOG_PAGE_SIZE));

/**
 * Danh mục + lưới bài + phân trang của trang blog. Phân trang theo đường dẫn tĩnh (…/trang/2) để vẫn dựng sẵn, có canonical riêng và
 * công cụ tìm kiếm đi theo được liên kết. `base` là đường dẫn trang 1 (/blog hoặc /blog/danh-muc/<slug>).
 */
export function BlogListing({ posts, categories, page, base, activeCategory }: { posts: Post[]; categories: Category[]; page: number; base: string; activeCategory?: string }) {
  const pg = paginate(posts, page, BLOG_PAGE_SIZE);
  return (
    <section className="sec">
      <nav aria-label="Danh mục" className="pill-links mb-8">
        {activeCategory ? (
          <Link href="/blog" className="pill">
            Tất cả
          </Link>
        ) : (
          <span className="pill on">Tất cả</span>
        )}
        {categories.map((c) => (
          <Link key={c.slug} href={`/blog/danh-muc/${c.slug}`} className={`pill${c.slug === activeCategory ? " on" : ""}`}>
            {c.icon} {c.name}
          </Link>
        ))}
      </nav>
      <BlogGrid posts={pg.rows} categories={categories} />
      <Pager page={pg.page} pages={pg.pages} total={pg.total} unit="bài viết" href={(p) => (p > 1 ? `${base}/trang/${p}` : base)} />
    </section>
  );
}
