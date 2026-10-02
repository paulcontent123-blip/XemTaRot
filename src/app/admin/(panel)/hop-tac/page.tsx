import Link from "next/link";
import { DashTopbar } from "@/components/account-shell";
import { ConfirmSubmitButton } from "@/components/admin/confirm-submit-button";
import { requireAdmin } from "@/lib/auth";
import { deletePartnerAction } from "@/lib/actions/partner-admin";
import { isPartnerType, listPartnerRequests, PARTNER_STATUS, PARTNER_STATUS_FLOW, PARTNER_TYPES, partnerSummary, type PartnerType } from "@/lib/data/admin-partner";

export const metadata = { title: "Đơn hợp tác" };

const PAGE_SIZE = 20;
const FLASH: Record<string, { text: string; err?: boolean }> = {
  deleted: { text: "Đã xóa đơn." },
  error: { text: "Thao tác không thành công, vui lòng thử lại.", err: true },
};
const fmt = (iso: string) => new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

/**
 * Đơn hợp tác: 5 loại form của trang /hop-tac (ứng tuyển Reader, B2B, cộng tác viên, đặt banner, đăng ký khóa học).
 * Mỗi loại một tab (kèm số đơn mới) và quy trình trạng thái riêng.
 */
export default async function PartnerRequestsPage(props: PageProps<"/admin/hop-tac">) {
  await requireAdmin(); // chứa thông tin cá nhân → chỉ admin
  const sp = await props.searchParams;
  const one = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const type: PartnerType = isPartnerType(one("loai")) ? (one("loai") as PartnerType) : "reader";
  const flow = PARTNER_STATUS_FLOW[type];
  const status = flow.includes(one("status")) ? one("status") : "";
  const q = one("q").trim().slice(0, 100);
  const page = Math.max(1, Number.parseInt(one("page"), 10) || 1);
  const flash = FLASH[one("saved")];

  const { total, all, counts, new_by_type, rows } = await listPartnerRequests({ type, q, status, page, pageSize: PAGE_SIZE });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const href = (over: Record<string, string | number>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ loai: type, q, status, page: page > 1 ? page : "", ...over })) if (v !== "" && v !== 1) params.set(k, String(v));
    return `/admin/hop-tac?${params}`;
  };

  return (
    <>
      <DashTopbar title="🤝 Đơn hợp tác">
        <Link href="/hop-tac" target="_blank" className="btn-ghost" style={{ padding: "7px 16px", fontSize: 13 }}>
          Xem trang Hợp tác ↗
        </Link>
      </DashTopbar>
      {flash && (
        <p role={flash.err ? "alert" : "status"} className={`dash-flash${flash.err ? " err" : ""}`}>
          {flash.text}
        </p>
      )}

      <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="Loại đơn">
        {(Object.keys(PARTNER_TYPES) as PartnerType[]).map((t) => (
          <Link key={t} href={`/admin/hop-tac?loai=${t}`} className={`pill${type === t ? " on" : ""}`} aria-current={type === t ? "true" : undefined}>
            {PARTNER_TYPES[t].icon} {PARTNER_TYPES[t].label}
            {(new_by_type[t] ?? 0) > 0 && <span className="ml-1.5 rounded-full bg-ora px-1.5 py-px text-[10px] font-bold text-white">{new_by_type[t]}</span>}
          </Link>
        ))}
      </div>

      <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="Lọc theo trạng thái">
        <Link href={href({ status: "", page: 1 })} className={`pill${status === "" ? " on" : ""}`}>
          Tất cả ({all})
        </Link>
        {flow.map((s) => (
          <Link key={s} href={href({ status: s, page: 1 })} className={`pill${status === s ? " on" : ""}`}>
            {PARTNER_STATUS[s].label} ({counts[s] ?? 0})
          </Link>
        ))}
      </div>

      <form className="dt-filter" role="search">
        <input type="hidden" name="loai" value={type} />
        {status && <input type="hidden" name="status" value={status} />}
        <input type="search" name="q" defaultValue={q} placeholder="Tìm theo tên, số điện thoại, nội dung, ghi chú…" aria-label="Tìm kiếm" />
        <button className="btn-main" style={{ padding: "8px 18px", fontSize: 13 }}>
          Lọc
        </button>
        {(q || status) && (
          <Link href={`/admin/hop-tac?loai=${type}`} className="text-[13px] text-muted underline">
            Xóa bộ lọc
          </Link>
        )}
      </form>

      <div className="dt-wrap">
        <table className="dt">
          <thead>
            <tr>
              <th>Người gửi</th>
              <th>{PARTNER_TYPES[type].main}</th>
              <th>Trạng thái</th>
              <th>Ngày gửi</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center text-muted" style={{ padding: 28 }}>
                  Chưa có đơn nào phù hợp.
                </td>
              </tr>
            )}
            {rows.map((r) => {
              const p = r.payload as Record<string, unknown>;
              const st = PARTNER_STATUS[r.status as string] ?? { label: String(r.status), cls: "sp-wait" };
              const summary = partnerSummary(r);
              return (
                <tr key={r.id}>
                  <td>
                    <Link href={`/admin/hop-tac/${r.id}`} className="font-semibold text-ink hover:text-ora">
                      {String(p.name ?? "(không tên)")}
                    </Link>
                    <div className="text-[12px] text-muted">{String(p.phone ?? "")}</div>
                  </td>
                  <td className="max-w-[340px] text-[12.5px] text-ink2">{summary.length > 110 ? `${summary.slice(0, 110)}…` : summary || "—"}</td>
                  <td>
                    <span className={`sp ${st.cls}`}>{st.label}</span>
                  </td>
                  <td className="whitespace-nowrap text-[12px] text-muted">{fmt(r.created_at)}</td>
                  <td>
                    <div className="flex items-center justify-end gap-2">
                      <Link href={`/admin/hop-tac/${r.id}`} className="act-btn">
                        Xem
                      </Link>
                      <form action={deletePartnerAction}>
                        <input type="hidden" name="id" value={r.id} />
                        <input type="hidden" name="type" value={type} />
                        <ConfirmSubmitButton className="act-btn act-del" message={`Xóa đơn của "${String(p.name ?? "")}"? Thao tác này không hoàn tác được.`}>
                          Xóa
                        </ConfirmSubmitButton>
                      </form>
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
