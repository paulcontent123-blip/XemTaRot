import Image from "next/image";
import Link from "next/link";
import type { Category, Post } from "@/lib/data/posts";

/** dd/mm/yyyy theo giờ Việt Nam (như thiết kế gốc: 15/01/2025). */
const fmt = (d: string) => new Date(d).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" });

/** Lưới blog theo thiết kế gốc: 1 bài lớn bên trái + danh sách bài nhỏ bên phải. */
export function BlogGrid({ posts, categories }: { posts: Post[]; categories: Category[] }) {
  if (posts.length === 0) return <p className="text-muted">Chưa có bài viết.</p>;
  const cat = (slug: string | null) => categories.find((c) => c.slug === slug);
  const [main, ...rest] = posts;
  const mainCat = cat(main.categorySlug);

  return (
    <div className="blog-grid">
      <Link href={`/blog/${main.slug}`} className="bg-main">
        <div className="bg-img">
          {main.coverUrl ? <Image src={main.coverUrl} alt={main.title} fill sizes="(max-width: 900px) 100vw, 600px" className="object-cover" /> : (mainCat?.icon ?? "🔮")}
        </div>
        <div className="bg-body">
          {mainCat && <div className="bg-cat">{mainCat.name}</div>}
          <h3 className="bg-title">{main.title}</h3>
          {main.excerpt && <p className="bg-exc">{main.excerpt}</p>}
          <time dateTime={main.publishedAt} className="bg-date">
            {fmt(main.publishedAt)}
          </time>
        </div>
      </Link>
      {rest.length > 0 && (
        <div className="bg-side">
          {rest.map((p) => {
            const c = cat(p.categorySlug);
            return (
              <Link key={p.slug} href={`/blog/${p.slug}`} className="bg-sm">
                <div className="bg-sm-img">
                  {p.coverUrl ? <Image src={p.coverUrl} alt="" fill sizes="76px" className="object-cover" /> : (c?.icon ?? "✨")}
                </div>
                <div className="bg-sm-body">
                  {c && <div className="bg-sm-cat">{c.name}</div>}
                  <h3 className="bg-sm-title">{p.title}</h3>
                  <time dateTime={p.publishedAt} className="bg-sm-date">
                    {fmt(p.publishedAt)}
                  </time>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
