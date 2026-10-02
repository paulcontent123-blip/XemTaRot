import Link from "next/link";
import { DashTopbar } from "@/components/account-shell";
import { DeleteReaderButton } from "@/components/admin/delete-reader-button";
import { requireAdmin } from "@/lib/auth";
import { Pager } from "@/components/pager";
import { listAdminReaders } from "@/lib/data/admin-readers";
import { pageHref, pageParam, paginate } from "@/lib/pagination";

export const metadata = { title: "Quản lý Reader" };

const FLASH: Record<string, { text: string; err?: boolean }> = {
  created: { text: "Đã thêm Reader." },
  updated: { text: "Đã lưu thay đổi." },
  deleted: { text: "Đã xóa Reader." },
  in_use: { text: "Reader này đã có lịch đặt nên không xóa được. Hãy sửa và bỏ chọn Đang hoạt động để ẩn Reader.", err: true },
  error: { text: "Thao tác không thành công, vui lòng thử lại.", err: true },
};

export default async function ReadersPage(props: PageProps<"/admin/readers">) {
  await requireAdmin();
  const sp = await props.searchParams;
  const flash = FLASH[String(Array.isArray(sp.saved) ? sp.saved[0] : (sp.saved ?? ""))];
  const readers = await listAdminReaders();
  const readerPage = paginate(readers, pageParam(sp.trang), 10);
  const active = readers.filter((r) => r.is_active).length;
  const sessions = readers.reduce((n, r) => n + r.booking_count, 0);

  return (
    <>
      <DashTopbar title="🧑‍🎤 Quản lý Reader">
        <Link href="/admin/readers/new" className="btn-main" style={{ padding: "9px 18px", fontSize: 13 }}>
          + Thêm Reader
        </Link>
      </DashTopbar>
      {flash && (
        <p role="status" className={`dash-flash${flash.err ? " err" : ""}`}>
          {flash.text}
        </p>
      )}
      <p className="mb-4 text-[13px] text-muted">
        {readers.length} Reader · {active} đang hoạt động · {sessions} lịch đặt (không tính lịch đã hủy)
      </p>

      <div className="dt-wrap">
        <table className="dt">
          <thead>
            <tr>
              <th>Reader</th>
              <th>Chuyên môn</th>
              <th>Đánh giá</th>
              <th>Lịch đặt</th>
              <th>Trạng thái</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {readers.length === 0 && (
              <tr>
                <td colSpan={6} className="text-center text-muted" style={{ padding: 28 }}>
                  Chưa có Reader nào.
                </td>
              </tr>
            )}
            {readerPage.rows.map((r) => (
              <tr key={r.slug}>
                <td>
                  <Link href={`/admin/readers/${r.slug}`} className="font-semibold text-ink hover:text-ora">
                    {r.icon} {r.name}
                  </Link>
                  <div className="text-[12px] text-muted">{r.experience_label} kinh nghiệm</div>
                </td>
                <td className="text-[12.5px] text-ink2">{r.specialties.join(", ") || "—"}</td>
                <td className="whitespace-nowrap text-[12.5px]">
                  {r.rating.toFixed(1)} ★ <span className="text-muted">({r.review_count})</span>
                </td>
                <td className="text-[12.5px]">{r.booking_count}</td>
                <td>
                  <span className={`sp ${r.is_active ? "sp-done" : "sp-miss"}`}>{r.is_active ? "Hoạt động" : "Đã ẩn"}</span>
                </td>
                <td>
                  <div className="flex items-center justify-end gap-2">
                    <Link href={`/admin/readers/${r.slug}/lich`} className="act-btn">
                      Xem lịch
                    </Link>
                    <Link href={`/admin/readers/${r.slug}`} className="act-btn">
                      Sửa
                    </Link>
                    <DeleteReaderButton slug={r.slug} label={r.name} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={readerPage.page} pages={readerPage.pages} total={readerPage.total} unit="Reader" href={(p) => pageHref("/admin/readers", {}, "trang", p)} />
    </>
  );
}
