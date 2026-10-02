"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Reader } from "@/lib/data/home";


const stars = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);
const firstName = (name: string) => name.split(" ")[0];

/** Lưới "Reader nổi bật" + popup hồ sơ Reader khi bấm vào thẻ (thiết kế gốc). */
export function ReaderGrid({ readers }: { readers: Reader[] }) {
  const [open, setOpen] = useState<Reader | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <div className="reader-grid">
        {readers.map((r) => (
          <div
            key={r.slug}
            className="rc"
            role="button"
            tabIndex={0}
            onClick={() => setOpen(r)}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setOpen(r))}
            aria-label={`Xem hồ sơ ${r.name}`}
          >
            <div className="rc-avatar">{r.icon}</div>
            <div className="rc-name">{r.name}</div>
            <div className="rc-exp">{r.experienceLabel} kinh nghiệm</div>
            <div className="rc-stars">
              {stars(r.stars)} ({r.reviewCount} đánh giá)
            </div>
            <div className="rc-specs">
              {r.specialties.map((s) => (
                <span key={s} className="rc-tag">
                  {s}
                </span>
              ))}
            </div>
            {r.energy && <div className="rc-energy">{r.energy}</div>}
            <Link href={`/dat-lich?reader=${r.slug}`} className="rc-btn" onClick={(e) => e.stopPropagation()}>
              Đặt lịch với {firstName(r.name)}
            </Link>
          </div>
        ))}
      </div>

      {open && (
        <div className="rp-modal" onClick={() => setOpen(null)}>
          <div className="rp-box" role="dialog" aria-modal="true" aria-label={`Hồ sơ ${open.name}`} onClick={(e) => e.stopPropagation()}>
            <button className="rp-close" onClick={() => setOpen(null)} aria-label="Đóng">
              ×
            </button>
            <div className="rp-hero">
              <div className="rp-av">{open.icon}</div>
              <div className="rp-name">{open.name}</div>
              {open.tagline && <div className="rp-tagline">{open.tagline}</div>}
              <div className="rp-stats">
                <div>
                  <div className="rp-stat-n">{open.experienceLabel}</div>
                  <div className="rp-stat-l">Kinh nghiệm</div>
                </div>
                <div>
                  <div className="rp-stat-n">{open.rating}★</div>
                  <div className="rp-stat-l">Đánh giá</div>
                </div>
                <div>
                  <div className="rp-stat-n">{open.reviewCount}</div>
                  <div className="rp-stat-l">Lượt xem</div>
                </div>
              </div>
            </div>
            <div className="rp-body">
              {open.energy && (
                <div className="rp-section">
                  <div className="rp-sec-title">THÔNG TIN NĂNG LƯỢNG</div>
                  <p className="text-[12.5px] leading-[1.7] text-muted">{open.energy}</p>
                </div>
              )}
              <div className="rp-section">
                <div className="rp-sec-title">THẾ MẠNH CHUYÊN SÂU</div>
                <div className="rp-chips">
                  {open.specialties.map((s) => (
                    <span key={s} className="rp-chip">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
              {(open.userReviews.length > 0 || open.reviews.length > 0) && (
                <div className="rp-section">
                  <div className="rp-sec-title">CẢM NHẬN TỪ KHÁCH CŨ</div>
                  {open.userReviews.map((rv, i) => (
                    <div key={`u${i}`} className="rp-review">
                      {rv.comment || "Khách hàng hài lòng với buổi xem bài."}
                      <div className="rp-review-user">
                        <span className="star-row" style={{ fontSize: 12 }}>
                          {"★".repeat(rv.stars)}
                          <span className="off">{"★".repeat(5 - rv.stars)}</span>
                        </span>{" "}
                        — {rv.author} · đã xem bài
                      </div>
                    </div>
                  ))}
                  {open.reviews.map((rv) => (
                    <div key={rv} className="rp-review">
                      {rv}
                      <div className="rp-review-user">★★★★★ — Khách hàng ẩn danh</div>
                    </div>
                  ))}
                </div>
              )}
              <div className="rp-sec-title">LINK AFFILIATE CÁ NHÂN</div>
              <div className="rp-aff">xemtarot.com.vn/{open.name.toLowerCase().replace(/ /g, "-")}</div>
              <Link href={`/dat-lich?reader=${open.slug}`} className="rp-book-btn">
                Đặt lịch với {firstName(open.name)}
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
