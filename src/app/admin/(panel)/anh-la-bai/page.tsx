import Link from "next/link";
import { DashTopbar } from "@/components/account-shell";
import { CardImageCell } from "@/components/admin/card-image-cell";
import { requireStaff } from "@/lib/auth";
import { getAllCards } from "@/lib/data/cards";
import { getSuits } from "@/lib/data/reference";

export const metadata = { title: "Ảnh lá bài" };

const PAGE_SIZE = 24;

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .toLowerCase();

export default async function CardImagesPage(props: PageProps<"/admin/anh-la-bai">) {
  await requireStaff();
  const sp = await props.searchParams;
  const one = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const q = one("q").trim();
  const group = one("group");
  const status = one("status") === "missing" ? "missing" : one("status") === "has" ? "has" : "all";
  const page = Math.max(1, Number.parseInt(one("page"), 10) || 1);

  const [cards, suits] = await Promise.all([getAllCards(), getSuits()]);
  const needle = fold(q);
  const filtered = cards.filter((c) => {
    if (group && (group === "major" ? c.arcana !== "major" : c.suit?.key !== group)) return false;
    if (status === "missing" && c.imageUrl) return false;
    if (status === "has" && !c.imageUrl) return false;
    return !needle || fold(`${c.nameEn} ${c.nameVi} ${c.slug}`).includes(needle);
  });
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const cur = Math.min(page, pages);
  const shown = filtered.slice((cur - 1) * PAGE_SIZE, cur * PAGE_SIZE);
  const withImage = cards.filter((c) => c.imageUrl).length;

  const href = (p: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, group, status: status === "all" ? "" : status })) if (v) params.set(k, v);
    if (p > 1) params.set("page", String(p));
    const s = params.toString();
    return `/admin/anh-la-bai${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <DashTopbar title="🖼️ Ảnh lá bài" />
      <p className="mb-4 text-[13px] text-muted">
        {withImage}/{cards.length} lá đã có ảnh · Ảnh được lưu trên Cloudinary (JPG/PNG/WebP, tối đa 5MB). Nên dùng ảnh dọc tỉ lệ 3:5.
      </p>

      <form className="dt-filter" role="search">
        <input type="search" name="q" defaultValue={q} placeholder="Tìm theo tên lá (Anh/Việt)…" aria-label="Tìm kiếm" />
        <select name="group" defaultValue={group} aria-label="Nhóm bài">
          <option value="">Tất cả nhóm</option>
          <option value="major">Ẩn Chính (22 lá)</option>
          {suits.map((s) => (
            <option key={s.key} value={s.key}>
              Bộ {s.nameVi}
            </option>
          ))}
        </select>
        <select name="status" defaultValue={status} aria-label="Trạng thái">
          <option value="all">Tất cả</option>
          <option value="has">Đã có ảnh</option>
          <option value="missing">Chưa có ảnh</option>
        </select>
        <button className="btn-main" style={{ padding: "8px 18px", fontSize: 13 }}>
          Lọc
        </button>
        {(q || group || status !== "all") && (
          <Link href="/admin/anh-la-bai" className="text-[13px] text-muted underline">
            Xóa bộ lọc
          </Link>
        )}
      </form>

      <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))" }}>
        {shown.length === 0 && <p className="text-muted">Không có lá bài phù hợp.</p>}
        {shown.map((c) => (
          <CardImageCell key={c.slug} slug={c.slug} nameEn={c.nameEn} nameVi={c.nameVi} imageUrl={c.imageUrl} />
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 text-[12.5px] text-muted">
        <span>{filtered.length} lá</span>
        {pages > 1 && (
          <nav aria-label="Phân trang" className="flex items-center gap-2">
            {cur > 1 && (
              <Link href={href(cur - 1)} className="act-btn">
                ← Trước
              </Link>
            )}
            <span>
              Trang {cur}/{pages}
            </span>
            {cur < pages && (
              <Link href={href(cur + 1)} className="act-btn">
                Sau →
              </Link>
            )}
          </nav>
        )}
      </div>
    </>
  );
}
