import Link from "next/link";
import { DashTopbar } from "@/components/account-shell";
import { DeleteGiftButton } from "@/components/admin/delete-gift-button";
import { requireAdmin } from "@/lib/auth";
import { GIFT_STATUSES, isGiftStatus, listGifts, type GiftStatus } from "@/lib/data/admin-gifts";
import { formatVnd } from "@/lib/format";

export const metadata = { title: "Quà tặng" };

const PAGE_SIZE = 20;
const FLASH: Record<string, { text: string; err?: boolean }> = {
  deleted: { text: "Đã xóa quà tặng." },
  error: { text: "Thao tác không thành công, vui lòng thử lại.", err: true },
};
const CLASS: Record<GiftStatus, string> = { pending: "sp-wait", issued: "sp-wait", sent: "sp-new", redeemed: "sp-done", cancelled: "sp-miss" };
const fmt = (iso: string) => new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default async function GiftsPage(props: PageProps<"/admin/gifts">) {
  await requireAdmin(); // chứa thông tin cá nhân → chỉ admin
  const sp = await props.searchParams;
  const one = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const q = one("q").trim().slice(0, 100);
  const status = isGiftStatus(one("status")) ? one("status") : "";
  const page = Math.max(1, Number.parseInt(one("page"), 10) || 1);
  const flash = FLASH[one("saved")];

  const { total, counts, rows } = await listGifts({ q, status, page, pageSize: PAGE_SIZE });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const href = (over: Record<string, string | number>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, status, page: page > 1 ? page : "", ...over })) if (v !== "" && v !== 1) params.set(k, String(v));
    const s = params.toString();
    return `/admin/gifts${s ? `?${s}` : ""}`;
  };

  const tabs: { key: "" | GiftStatus; label: string; n: number }[] = [
    { key: "", label: "Tất cả", n: counts.all },
    ...(Object.keys(GIFT_STATUSES) as GiftStatus[]).map((k) => ({ key: k, label: GIFT_STATUSES[k], n: counts[k] })),
  ];

  return (
    <>
      <DashTopbar title="🎁 Quà tặng" />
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
        <input type="search" name="q" defaultValue={q} placeholder="Tìm theo tên, số điện thoại, email người tặng/nhận hoặc mã voucher…" aria-label="Tìm kiếm" />
        {status && <input type="hidden" name="status" value={status} />}
        <button className="btn-main" style={{ padding: "8px 18px", fontSize: 13 }}>
          Lọc
        </button>
        {(q || status) && (
          <Link href="/admin/gifts" className="text-[13px] text-muted underline">
            Xóa bộ lọc
          </Link>
        )}
      </form>

      <div className="dt-wrap">
        <table className="dt">
          <thead>
            <tr>
              <th>Người tặng</th>
              <th>Người nhận</th>
              <th>Gói</th>
              <th>Mã voucher</th>
              <th>Trạng thái</th>
              <th>Ngày gửi</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="text-center text-muted" style={{ padding: 28 }}>
                  Chưa có yêu cầu tặng quà nào phù hợp.
                </td>
              </tr>
            )}
            {rows.map((g) => (
              <tr key={g.id}>
                <td>
                  <Link href={`/admin/gifts/${g.id}`} className="font-semibold text-ink hover:text-ora">
                    {g.sender_name}
                  </Link>
                  <div className="text-[12px] text-muted">{g.sender_phone}</div>
                </td>
                <td className="text-[12.5px]">
                  <div>{g.recipient_name || "—"}</div>
                  <div className="text-muted">{g.recipient_zalo || g.recipient_email}</div>
                </td>
                <td className="text-[12.5px]">
                  {g.package_name}
                  <div className="text-[11.5px] text-muted">{formatVnd(g.amount)}</div>
                </td>
                <td className="whitespace-nowrap text-[12px]">
                  <div className="font-mono">{g.voucher_code ?? "—"}</div>
                  {g.voucher_code && <div className="text-[11px] text-muted">Đã dùng {g.sessions_used}/{g.sessions_total ?? 0} buổi</div>}
                </td>
                <td>
                  <span className={`sp ${CLASS[g.status]}`}>{GIFT_STATUSES[g.status]}</span>
                </td>
                <td className="whitespace-nowrap text-[12px] text-muted">{fmt(g.created_at)}</td>
                <td>
                  <div className="flex items-center justify-end gap-2">
                    <Link href={`/admin/gifts/${g.id}`} className="act-btn">
                      Xem
                    </Link>
                    <DeleteGiftButton id={g.id} label={g.sender_name} />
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
