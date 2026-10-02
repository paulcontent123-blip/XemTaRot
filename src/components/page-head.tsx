import { Breadcrumbs, type Crumb } from "./breadcrumbs";

/**
 * Dải tiêu đề đầu trang con (thiết kế gốc: nền gradient, nhãn nhỏ màu vàng, H1 Playfair có phần in nghiêng màu cam).
 * `accent` là phần cuối của H1 được in nghiêng; H1 đầy đủ = title + " " + accent.
 */
export function PageHead({
  crumbs,
  label,
  title,
  accent,
  after,
  intro,
  dark = false,
}: {
  crumbs: Crumb[];
  label?: string;
  title: string;
  accent?: string;
  /** Phần chữ thường đặt SAU phần in nghiêng (vd. "Hỏi <i>bất cứ điều gì</i> — Nhận câu trả lời ngay"). */
  after?: string;
  intro?: React.ReactNode;
  dark?: boolean;
}) {
  return (
    <div className={`page-head${dark ? " dark" : ""}`}>
      <div className="page-head-inner">
        <Breadcrumbs items={crumbs} />
        {label && <div className="sec-label">{label}</div>}
        <h1 className="page-h1">
          {title}
          {accent && (
            <>
              {" "}
              <i>{accent}</i>
            </>
          )}
          {after && <> {after}</>}
        </h1>
        {intro && <p className="page-intro">{intro}</p>}
      </div>
    </div>
  );
}
