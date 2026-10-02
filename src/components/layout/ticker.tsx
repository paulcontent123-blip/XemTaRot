import Link from "next/link";
import { getAnnouncements } from "@/lib/data/reference";

/** Dòng chữ chạy dưới menu (bảng announcements). Nhân đôi danh sách để vòng chạy liền mạch. */
export async function Ticker() {
  const items = await getAnnouncements();
  if (items.length === 0) return null;
  const loop = [...items, ...items];
  return (
    <div className="ticker" aria-label="Thông báo">
      <div className="ticker-track">
        {loop.map((a, i) => {
          const content = (
            <>
              <span className="ts" aria-hidden>
                ✦
              </span>
              {a.text}
            </>
          );
          // Bản sao thứ hai chỉ để hiệu ứng: ẩn với trình đọc màn hình và không cho tab vào.
          const dup = i >= items.length;
          return a.href ? (
            <Link key={`${a.id}-${i}`} href={a.href} className="ti" aria-hidden={dup} tabIndex={dup ? -1 : undefined}>
              {content}
            </Link>
          ) : (
            <span key={`${a.id}-${i}`} className="ti" aria-hidden={dup}>
              {content}
            </span>
          );
        })}
      </div>
    </div>
  );
}
