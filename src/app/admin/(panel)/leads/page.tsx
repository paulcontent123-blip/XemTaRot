import Link from "next/link";
import { DashTopbar } from "@/components/account-shell";
import { DeleteLeadButton } from "@/components/admin/delete-lead-button";
import { requireAdmin } from "@/lib/auth";
import { LEAD_STATUSES, LEAD_TYPES, isLeadStatus, isLeadType, leadSummary, listLeads, type LeadStatus } from "@/lib/data/admin-leads";

export const metadata = { title: "Lead" };

const PAGE_SIZE = 20;
const FLASH: Record<string, { text: string; err?: boolean }> = {
  deleted: { text: "Đã xóa lead." },
  error: { text: "Thao tác không thành công, vui lòng thử lại.", err: true },
};
const STATUS_CLASS: Record<LeadStatus, string> = { new: "sp-new", contacted: "sp-wait", done: "sp-done", spam: "sp-miss" };

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default async function LeadsPage(props: PageProps<"/admin/leads">) {
  await requireAdmin(); // lead chứa thông tin cá nhân → chỉ admin
  const sp = await props.searchParams;
  const one = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const q = one("q").trim().slice(0, 100);
  const type = isLeadType(one("type")) ? one("type") : "";
  const status = isLeadStatus(one("status")) ? one("status") : "";
  const page = Math.max(1, Number.parseInt(one("page"), 10) || 1);
  const flash = FLASH[one("saved")];

  const { total, counts, rows } = await listLeads({ q, type, status, page, pageSize: PAGE_SIZE });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const href = (over: Record<string, string | number>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, type, status, page: page > 1 ? page : "", ...over })) if (v !== "" && v !== 1) params.set(k, String(v));
    const s = params.toString();
    return `/admin/leads${s ? `?${s}` : ""}`;
  };

  const tabs: { key: "" | LeadStatus; label: string; n: number }[] = [
    { key: "", label: "Tất cả", n: counts.all },
    ...(Object.keys(LEAD_STATUSES) as LeadStatus[]).map((k) => ({ key: k, label: LEAD_STATUSES[k], n: counts[k] })),
  ];

  return (
    <>
      <DashTopbar title="📋 Lead" />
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
        <input type="search" name="q" defaultValue={q} placeholder="Tìm theo tên, số điện thoại, email, nội dung, ghi chú…" aria-label="Tìm kiếm" />
        <select name="type" defaultValue={type} aria-label="Loại lead">
          <option value="">Tất cả loại</option>
          {Object.entries(LEAD_TYPES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        {status && <input type="hidden" name="status" value={status} />}
        <button className="btn-main" style={{ padding: "8px 18px", fontSize: 13 }}>
          Lọc
        </button>
        {(q || type || status) && (
          <Link href="/admin/leads" className="text-[13px] text-muted underline">
            Xóa bộ lọc
          </Link>
        )}
      </form>

      <div className="dt-wrap">
        <table className="dt">
          <thead>
            <tr>
              <th>Khách hàng</th>
              <th>Liên hệ</th>
              <th>Loại</th>
              <th>Nội dung</th>
              <th>Trạng thái</th>
              <th>Ngày gửi</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="text-center text-muted" style={{ padding: 28 }}>
                  Chưa có lead nào phù hợp.
                </td>
              </tr>
            )}
            {rows.map((l) => {
              const s = leadSummary(l);
              return (
                <tr key={l.id}>
                  <td>
                    <Link href={`/admin/leads/${l.id}`} className="font-semibold text-ink hover:text-ora">
                      {s.name || "(không tên)"}
                    </Link>
                  </td>
                  <td className="text-[12.5px]">
                    <div>{s.phone || "—"}</div>
                    {s.email && <div className="text-muted">{s.email}</div>}
                  </td>
                  <td className="whitespace-nowrap text-[12.5px]">{LEAD_TYPES[l.type] ?? l.type}</td>
                  <td style={{ maxWidth: 300 }} className="text-[12.5px] text-ink2">
                    {s.message ? (s.message.length > 90 ? `${s.message.slice(0, 90)}…` : s.message) : "—"}
                  </td>
                  <td>
                    <span className={`sp ${STATUS_CLASS[l.status]}`}>{LEAD_STATUSES[l.status]}</span>
                  </td>
                  <td className="whitespace-nowrap text-[12px] text-muted">{fmt(l.created_at)}</td>
                  <td>
                    <div className="flex items-center justify-end gap-2">
                      <Link href={`/admin/leads/${l.id}`} className="act-btn">
                        Xem
                      </Link>
                      <DeleteLeadButton id={l.id} label={s.name || l.id} />
                    </div>
                  </td>
                </tr>
              );
            })}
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
