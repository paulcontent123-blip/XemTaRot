import Link from "next/link";

/** Thanh phân trang dùng chung (liên kết ?trang=N, không cần JavaScript). Chỉ hiện nút khi có nhiều hơn một trang. */
export function Pager({ page, pages, total, href, unit = "kết quả" }: { page: number; pages: number; total: number; href: (page: number) => string; unit?: string }) {
  return (
    <div className="mt-4 flex items-center justify-between gap-3 text-[12.5px] text-muted">
      <span>
        {total} {unit}
      </span>
      {pages > 1 && (
        <nav aria-label="Phân trang" className="flex items-center gap-2">
          {page > 1 && (
            <Link href={href(page - 1)} className="act-btn">
              ← Trước
            </Link>
          )}
          <span>
            Trang {page}/{pages}
          </span>
          {page < pages && (
            <Link href={href(page + 1)} className="act-btn">
              Sau →
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
