import Link from "next/link";
import { DashTopbar } from "@/components/account-shell";
import { DeleteMeaningButton } from "@/components/admin/delete-meaning-button";
import { requireStaff } from "@/lib/auth";
import { getAllCards, type Orientation } from "@/lib/data/cards";
import { getAllMeanings, isOrientation, ORIENTATION_LABEL } from "@/lib/data/admin-meanings";
import { getSuits, getTopics } from "@/lib/data/reference";
import { formatDate } from "@/lib/format";

export const metadata = { title: "Lời giải lá bài" };

const PAGE_SIZE = 20;
const FLASH: Record<string, { text: string; err?: boolean }> = {
  create: { text: "Đã thêm lời giải." },
  update: { text: "Đã lưu thay đổi." },
  deleted: { text: "Đã xóa lời giải." },
  error: { text: "Thao tác không thành công, vui lòng thử lại.", err: true },
};

/** Bỏ dấu + hạ chữ thường để tìm "the fool", "nguoi", "tinh yeu" đều ra kết quả. */
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .toLowerCase();

type Row = {
  cardSlug: string;
  cardName: string;
  cardNameVi: string;
  topic: string;
  topicName: string;
  orientation: Orientation;
  content: string | null;
  updatedAt: string | null;
};

export default async function MeaningsPage(props: PageProps<"/admin/loi-giai">) {
  await requireStaff();
  const sp = await props.searchParams;
  const one = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const q = one("q").trim();
  const group = one("group");
  const topicFilter = one("topic");
  const oriFilter = one("o");
  const status = one("status") === "missing" ? "missing" : one("status") === "has" ? "has" : "all";
  const page = Math.max(1, Number.parseInt(one("page"), 10) || 1);
  const flash = FLASH[one("saved")];

  const [cards, topics, suits, meanings] = await Promise.all([getAllCards(), getTopics(), getSuits(), getAllMeanings()]);
  const topicName = new Map(topics.map((t) => [t.key, t.name]));
  const byKey = new Map(meanings.map((m) => [`${m.cardSlug}:${m.topic}:${m.orientation}`, m]));
  const orientations: Orientation[] = isOrientation(oriFilter) ? [oriFilter] : ["upright", "reversed"];

  // Mọi tổ hợp lá × chủ đề × chiều, gắn lời giải nếu đã có → lọc "đã có / chưa có" trên cùng một danh sách.
  const rows: Row[] = [];
  for (const c of cards) {
    if (group && (group === "major" ? c.arcana !== "major" : c.suit?.key !== group)) continue;
    for (const t of topics) {
      if (topicFilter && t.key !== topicFilter) continue;
      for (const o of orientations) {
        const m = byKey.get(`${c.slug}:${t.key}:${o}`);
        rows.push({
          cardSlug: c.slug,
          cardName: c.nameEn,
          cardNameVi: c.nameVi,
          topic: t.key,
          topicName: topicName.get(t.key) ?? t.key,
          orientation: o,
          content: m?.content ?? null,
          updatedAt: m?.updatedAt ?? null,
        });
      }
    }
  }

  const needle = fold(q);
  const filtered = rows.filter((r) => {
    if (status === "has" && !r.content) return false;
    if (status === "missing" && r.content) return false;
    if (!needle) return true;
    return fold(`${r.cardName} ${r.cardNameVi} ${r.cardSlug} ${r.topicName} ${r.content ?? ""}`).includes(needle);
  });

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const cur = Math.min(page, pages);
  const shown = filtered.slice((cur - 1) * PAGE_SIZE, cur * PAGE_SIZE);

  const cardsWithContent = new Set(meanings.map((m) => m.cardSlug)).size;
  const pageHref = (p: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, group, topic: topicFilter, o: oriFilter, status: status === "all" ? "" : status })) if (v) params.set(k, v);
    if (p > 1) params.set("page", String(p));
    const s = params.toString();
    return `/admin/loi-giai${s ? `?${s}` : ""}`;
  };
  const newHref = (r: Row) => `/admin/loi-giai/new?card=${r.cardSlug}&topic=${r.topic}&o=${r.orientation}`;
  const editHref = (r: Row) => `/admin/loi-giai/edit?card=${r.cardSlug}&topic=${r.topic}&o=${r.orientation}`;

  return (
    <>
      <DashTopbar title="🃏 Lời giải lá bài">
        <div className="flex items-center gap-2">
          <Link href="/admin/loi-giai/import" className="btn-ghost" style={{ padding: "7px 16px", fontSize: 13 }}>
            📥 Nhập Excel/CSV
          </Link>
          <Link href="/admin/loi-giai/new" className="btn-main" style={{ padding: "9px 18px", fontSize: 13 }}>
            + Thêm lời giải
          </Link>
        </div>
      </DashTopbar>

      {flash && (
        <p role="status" className={`dash-flash${flash.err ? " err" : ""}`}>
          {flash.text}
        </p>
      )}
      <p className="mb-4 text-[13px] text-muted">
        {cardsWithContent}/{cards.length} lá đã có lời giải · {meanings.length} đoạn · Lá chưa có lời giải bị noindex và không vào sitemap.
      </p>

      <form className="dt-filter" role="search">
        <input type="search" name="q" defaultValue={q} placeholder="Tìm theo tên lá (Anh/Việt), chủ đề hoặc nội dung…" aria-label="Tìm kiếm" />
        <select name="group" defaultValue={group} aria-label="Nhóm bài">
          <option value="">Tất cả nhóm</option>
          <option value="major">Ẩn Chính (22 lá)</option>
          {suits.map((s) => (
            <option key={s.key} value={s.key}>
              Bộ {s.nameVi}
            </option>
          ))}
        </select>
        <select name="topic" defaultValue={topicFilter} aria-label="Chủ đề">
          <option value="">Tất cả chủ đề</option>
          {topics.map((t) => (
            <option key={t.key} value={t.key}>
              {t.icon} {t.name}
            </option>
          ))}
        </select>
        <select name="o" defaultValue={oriFilter} aria-label="Chiều lá bài">
          <option value="">Xuôi + ngược</option>
          <option value="upright">Chỉ xuôi</option>
          <option value="reversed">Chỉ ngược</option>
        </select>
        <select name="status" defaultValue={status} aria-label="Trạng thái">
          <option value="all">Tất cả</option>
          <option value="has">Đã có lời giải</option>
          <option value="missing">Chưa có lời giải</option>
        </select>
        <button className="btn-main" style={{ padding: "8px 18px", fontSize: 13 }}>
          Lọc
        </button>
        {(q || group || topicFilter || oriFilter || status !== "all") && (
          <Link href="/admin/loi-giai" className="text-[13px] text-muted underline">
            Xóa bộ lọc
          </Link>
        )}
      </form>

      <div className="dt-wrap">
        <table className="dt">
          <thead>
            <tr>
              <th>Lá bài</th>
              <th>Chủ đề</th>
              <th>Chiều</th>
              <th>Lời giải</th>
              <th>Cập nhật</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={6} className="text-center text-muted" style={{ padding: 28 }}>
                  Không có kết quả phù hợp.
                </td>
              </tr>
            )}
            {shown.map((r) => (
              <tr key={`${r.cardSlug}:${r.topic}:${r.orientation}`}>
                <td>
                  <div className="font-semibold text-ink">{r.cardName}</div>
                  <div className="text-[11.5px] text-muted">{r.cardNameVi}</div>
                </td>
                <td>{r.topicName}</td>
                <td>{ORIENTATION_LABEL[r.orientation]}</td>
                <td style={{ maxWidth: 380 }}>
                  {r.content ? (
                    <span className="text-[12.5px] text-ink2">{r.content.length > 140 ? `${r.content.slice(0, 140)}…` : r.content}</span>
                  ) : (
                    <span className="sp sp-miss">Chưa có</span>
                  )}
                </td>
                <td className="whitespace-nowrap text-[12px] text-muted">{r.updatedAt ? formatDate(r.updatedAt) : "—"}</td>
                <td>
                  <div className="flex items-center justify-end gap-2">
                    {r.content ? (
                      <>
                        <Link href={editHref(r)} className="act-btn">
                          Sửa
                        </Link>
                        <DeleteMeaningButton
                          cardSlug={r.cardSlug}
                          topic={r.topic}
                          orientation={r.orientation}
                          label={`${r.cardName} · ${r.topicName} · ${ORIENTATION_LABEL[r.orientation]}`}
                        />
                      </>
                    ) : (
                      <Link href={newHref(r)} className="act-btn">
                        + Thêm
                      </Link>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 text-[12.5px] text-muted">
        <span>{filtered.length} kết quả</span>
        {pages > 1 && (
          <nav aria-label="Phân trang" className="flex items-center gap-2">
            {cur > 1 && (
              <Link href={pageHref(cur - 1)} className="act-btn">
                ← Trước
              </Link>
            )}
            <span>
              Trang {cur}/{pages}
            </span>
            {cur < pages && (
              <Link href={pageHref(cur + 1)} className="act-btn">
                Sau →
              </Link>
            )}
          </nav>
        )}
      </div>
    </>
  );
}
