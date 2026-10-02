import Link from "next/link";
import { DashTopbar } from "@/components/account-shell";
import { requireAdmin, ROLE_LABEL, type Role } from "@/lib/auth";
import { isUserRole, listUsers } from "@/lib/data/admin-users";
import { getPlans } from "@/lib/data/home";

export const metadata = { title: "Người dùng" };

const PAGE_SIZE = 20;
const ROLE_CLASS: Record<Role, string> = { admin: "sp-miss", editor: "sp-wait", user: "sp-new" };
const fmt = (iso: string) => new Date(iso).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

export default async function UsersPage(props: PageProps<"/admin/nguoi-dung">) {
  await requireAdmin(); // danh sách chứa thông tin cá nhân + phân quyền → chỉ admin
  const sp = await props.searchParams;
  const one = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const q = one("q").trim().slice(0, 100);
  const role = isUserRole(one("role")) ? one("role") : "";
  const page = Math.max(1, Number.parseInt(one("page"), 10) || 1);

  const [{ total, counts, rows }, plans] = await Promise.all([listUsers({ q, role, page, pageSize: PAGE_SIZE }), getPlans()]);
  const planName = (slug: string) => plans.find((p) => p.slug === slug)?.name ?? slug;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const href = (over: Record<string, string | number>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, role, page: page > 1 ? page : "", ...over })) if (v !== "" && v !== 1) params.set(k, String(v));
    const s = params.toString();
    return `/admin/nguoi-dung${s ? `?${s}` : ""}`;
  };

  const tabs: { key: "" | Role; label: string; n: number }[] = [
    { key: "", label: "Tất cả", n: counts.all },
    { key: "admin", label: ROLE_LABEL.admin, n: counts.admin },
    { key: "editor", label: ROLE_LABEL.editor, n: counts.editor },
    { key: "user", label: ROLE_LABEL.user, n: counts.user },
  ];

  return (
    <>
      <DashTopbar title="👥 Người dùng">
        <Link href="/admin/nguoi-dung/new" className="btn-main" style={{ padding: "9px 18px", fontSize: 13 }}>
          + Thêm người dùng
        </Link>
      </DashTopbar>

      <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="Lọc theo vai trò">
        {tabs.map((t) => (
          <Link key={t.key} href={href({ role: t.key, page: 1 })} className={`pill${role === t.key ? " on" : ""}`} aria-current={role === t.key ? "true" : undefined}>
            {t.label} ({t.n})
          </Link>
        ))}
      </div>

      <form className="dt-filter" role="search">
        <input type="search" name="q" defaultValue={q} placeholder="Tìm theo email hoặc họ tên…" aria-label="Tìm kiếm" />
        {role && <input type="hidden" name="role" value={role} />}
        <button className="btn-main" style={{ padding: "8px 18px", fontSize: 13 }}>
          Lọc
        </button>
        {(q || role) && (
          <Link href="/admin/nguoi-dung" className="text-[13px] text-muted underline">
            Xóa bộ lọc
          </Link>
        )}
      </form>

      <div className="dt-wrap">
        <table className="dt">
          <thead>
            <tr>
              <th>Người dùng</th>
              <th>Vai trò</th>
              <th>Gói</th>
              <th>Đăng nhập gần nhất</th>
              <th>Trạng thái</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="text-center text-muted" style={{ padding: 28 }}>
                  Chưa có người dùng nào phù hợp.
                </td>
              </tr>
            )}
            {rows.map((u) => (
              <tr key={u.id}>
                <td>
                  <Link href={`/admin/nguoi-dung/${u.id}`} className="font-semibold text-ink hover:text-ora">
                    {u.display_name ?? u.email}
                  </Link>
                  <div className="text-[12px] text-muted">{u.display_name ? u.email : "—"}</div>
                </td>
                <td>
                  <span className={`sp ${ROLE_CLASS[u.role]}`}>{ROLE_LABEL[u.role]}</span>
                </td>
                <td className="text-[12.5px]">
                  {planName(u.plan_slug)}
                  {u.plan_expires_at && <div className="text-[11.5px] text-muted">đến {fmt(u.plan_expires_at)}</div>}
                </td>
                <td className="whitespace-nowrap text-[12.5px]">
                  {u.last_login_at ? fmt(u.last_login_at) : "—"}
                  <div className="text-[11.5px] text-muted">Tạo {fmt(u.created_at)}</div>
                </td>
                <td>{u.is_active ? <span className="sp sp-done">Đang hoạt động</span> : <span className="sp sp-miss">Đã khóa</span>}</td>
                <td>
                  <div className="flex items-center justify-end">
                    <Link href={`/admin/nguoi-dung/${u.id}`} className="act-btn">
                      Quản lý
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 text-[12.5px] text-muted">
        <span>{total} kết quả</span>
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
