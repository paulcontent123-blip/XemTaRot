import Link from "next/link";
import { DashTopbar } from "@/components/account-shell";
import { DeletePostButton } from "@/components/admin/delete-post-button";
import { requireStaff } from "@/lib/auth";
import { POST_STATUSES, isPostStatus, listPosts, type PostStatus } from "@/lib/data/admin-posts";
import { MIN_INDEXABLE_CHARS, getCategories } from "@/lib/data/posts";

export const metadata = { title: "Blog CMS" };

const PAGE_SIZE = 20;
const FLASH: Record<string, { text: string; err?: boolean }> = {
  deleted: { text: "Đã xóa bài viết." },
  error: { text: "Thao tác không thành công, vui lòng thử lại.", err: true },
};
// Server Component chạy một lần mỗi request nên đọc giờ hiện tại ở đây là an toàn (quy tắc purity của React chỉ áp cho render lặp lại).
const nowMs = () => Date.now();
const fmt = (iso: string) => new Date(iso).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

export default async function BlogAdminPage(props: PageProps<"/admin/blog">) {
  await requireStaff();
  const sp = await props.searchParams;
  const one = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const q = one("q").trim().slice(0, 100);
  const status = isPostStatus(one("status")) ? one("status") : "";
  const category = one("category");
  const page = Math.max(1, Number.parseInt(one("page"), 10) || 1);
  const flash = FLASH[one("saved")];

  const [{ total, counts, rows }, categories] = await Promise.all([listPosts({ q, status, category, page, pageSize: PAGE_SIZE }), getCategories()]);
  const catName = new Map(categories.map((c) => [c.slug, `${c.icon} ${c.name}`]));
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const now = nowMs();

  const href = (over: Record<string, string | number>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, status, category, page: page > 1 ? page : "", ...over })) if (v !== "" && v !== 1) params.set(k, String(v));
    const s = params.toString();
    return `/admin/blog${s ? `?${s}` : ""}`;
  };

  const tabs: { key: "" | PostStatus; label: string; n: number }[] = [
    { key: "", label: "Tất cả", n: counts.all },
    ...(Object.keys(POST_STATUSES) as PostStatus[]).map((k) => ({ key: k, label: POST_STATUSES[k], n: counts[k] })),
  ];

  return (
    <>
      <DashTopbar title="📝 Blog CMS">
        <div className="flex items-center gap-2">
          <Link href="/admin/blog/danh-muc" className="btn-ghost" style={{ padding: "7px 16px", fontSize: 13 }}>
            Danh mục
          </Link>
          <Link href="/admin/blog/new" className="btn-main" style={{ padding: "9px 18px", fontSize: 13 }}>
            + Viết bài mới
          </Link>
        </div>
      </DashTopbar>
      {flash && (
        <p role="status" className={`dash-flash${flash.err ? " err" : ""}`}>
          {flash.text}
        </p>
      )}

      <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="Lọc theo trạng thái">
        {tabs.map((t) => (
          <Link key={t.key} href={href({ status: t.key, page: 1 })} className={`pill${status === t.key ? " on" : ""}`} aria-current={status === t.key ? "true" : undefined}>
            {t.label} ({t.n})
          </Link>
        ))}
      </div>

      <form className="dt-filter" role="search">
        <input type="search" name="q" defaultValue={q} placeholder="Tìm theo tiêu đề hoặc slug…" aria-label="Tìm kiếm" />
        <select name="category" defaultValue={category} aria-label="Danh mục">
          <option value="">Tất cả danh mục</option>
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.icon} {c.name}
            </option>
          ))}
        </select>
        {status && <input type="hidden" name="status" value={status} />}
        <button className="btn-main" style={{ padding: "8px 18px", fontSize: 13 }}>
          Lọc
        </button>
        {(q || category || status) && (
          <Link href="/admin/blog" className="text-[13px] text-muted underline">
            Xóa bộ lọc
          </Link>
        )}
      </form>

      <div className="dt-wrap">
        <table className="dt">
          <thead>
            <tr>
              <th>Bài viết</th>
              <th>Danh mục</th>
              <th>Trạng thái</th>
              <th>Ngày đăng</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center text-muted" style={{ padding: 28 }}>
                  Chưa có bài viết nào phù hợp.
                </td>
              </tr>
            )}
            {rows.map((p) => {
              const scheduled = p.status === "published" && p.published_at && new Date(p.published_at).getTime() > now;
              const thin = p.chars < MIN_INDEXABLE_CHARS;
              return (
                <tr key={p.id}>
                  <td style={{ maxWidth: 380 }}>
                    <Link href={`/admin/blog/${p.id}`} className="font-semibold text-ink hover:text-ora">
                      {p.title}
                    </Link>
                    <div className="text-[11.5px] text-muted">
                      /{p.slug} · {p.chars} ký tự{thin && <span className="text-rose"> · nội dung mỏng (noindex)</span>}
                    </div>
                  </td>
                  <td className="text-[12.5px]">{p.category_slug ? (catName.get(p.category_slug) ?? p.category_slug) : "—"}</td>
                  <td>
                    <span className={`sp ${scheduled ? "sp-wait" : p.status === "published" ? "sp-done" : "sp-new"}`}>{scheduled ? "Hẹn giờ" : POST_STATUSES[p.status]}</span>
                  </td>
                  <td className="whitespace-nowrap text-[12px] text-muted">{p.published_at ? fmt(p.published_at) : "—"}</td>
                  <td>
                    <div className="flex items-center justify-end gap-2">
                      <Link href={`/admin/blog/${p.id}`} className="act-btn">
                        Sửa
                      </Link>
                      {p.status === "published" && !scheduled && (
                        <a href={`/blog/${p.slug}`} target="_blank" rel="noopener noreferrer" className="act-btn">
                          Xem
                        </a>
                      )}
                      <DeletePostButton id={p.id} label={p.title} />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 text-[12.5px] text-muted">
        <span>{total} bài viết</span>
        {pages > 1 && (
          <nav aria-label="Phân trang" className="flex items-center gap-2">
            {page > 1 && (
              <Link href={href({ page: page - 1 })} className="act-btn">
                ← Trước
              </Link>
            )}
            <span>
              Trang {Math.min(page, pages)}/{pages}
            </span>
            {page < pages && (
              <Link href={href({ page: page + 1 })} className="act-btn">
                Sau →
              </Link>
            )}
          </nav>
        )}
      </div>
    </>
  );
}
