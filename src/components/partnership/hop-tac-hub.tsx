"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { formatVnd } from "@/lib/format";
import type { Course, Hub, HubKey } from "@/lib/data/partnership";
import { PartnerForm } from "./partner-form";

type Modal = { kind: "banner" | "academy"; course?: string } | null;

const B2B_EVENTS = ["Valentine / Lễ tình nhân", "Halloween", "Khai trương / Grand opening", "Team building", "Sinh nhật thương hiệu", "Khác"];
const EXPERIENCE = ["Dưới 1 năm", "1-2 năm", "2-5 năm", "Trên 5 năm"];

/**
 * Phần tương tác của trang Hợp tác theo thiết kế gốc: 4 thẻ hub → nút mở form ứng tuyển Reader / danh sách khóa học (cuộn xuống tới phần đó),
 * mở cửa sổ báo giá B2B / đăng ký CTV. Hội đồng Cố vấn và khung banner do server dựng, truyền vào qua `council`.
 * Link từ menu (#tuyen-reader, #academy, #b2b, #affiliate, #banner) mở đúng phần tương ứng.
 */
export function HopTacHub({
  hubs,
  courses,
  council,
  bannerHeadline,
  bannerText,
  percent,
  dailyIncome,
}: {
  hubs: Hub[];
  courses: Course[];
  council: React.ReactNode;
  bannerHeadline: string;
  bannerText: string;
  percent: number;
  /** thu nhập ví dụ mỗi ngày (đã tính từ giá gói Tiêu Chuẩn) */
  dailyIncome: { sessions: number; price: number; total: number };
}) {
  const [readerOpen, setReaderOpen] = useState(false);
  const [academyOpen, setAcademyOpen] = useState(false);
  const [b2bOpen, setB2bOpen] = useState(false);
  const [affiliateOpen, setAffiliateOpen] = useState(false);
  const [modal, setModal] = useState<Modal>(null);
  const readerRef = useRef<HTMLDivElement>(null);
  const academyRef = useRef<HTMLDivElement>(null);
  const b2bRef = useRef<HTMLDivElement>(null);
  const affiliateRef = useRef<HTMLDivElement>(null);

  function open(key: HubKey | "banner") {
    if (key === "reader") {
      setReaderOpen(true);
      setTimeout(() => readerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    } else if (key === "academy") {
      setAcademyOpen(true);
      setTimeout(() => academyRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    } else if (key === "b2b") {
      setB2bOpen(true);
      setTimeout(() => b2bRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    } else if (key === "affiliate") {
      setAffiliateOpen(true);
      setTimeout(() => affiliateRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    } else setModal({ kind: key });
  }

  // Mở đúng phần theo #hash (vào trang từ menu hoặc bấm link cùng trang).
  useEffect(() => {
    const MAP: Record<string, HubKey | "banner"> = { "#tuyen-reader": "reader", "#academy": "academy", "#b2b": "b2b", "#affiliate": "affiliate", "#banner": "banner" };
    const apply = () => {
      const key = MAP[window.location.hash];
      if (key) open(key);
    };
    apply();
    // Bấm link menu khi đang ở sẵn trang này: Next đổi URL bằng pushState nên KHÔNG có sự kiện hashchange → tự bắt cú bấm vào link cùng trang.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href*='#']") as HTMLAnchorElement | null;
      if (!a || a.pathname !== window.location.pathname) return;
      const key = MAP[a.hash];
      if (key) setTimeout(() => open(key), 0);
    };
    window.addEventListener("hashchange", apply);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("hashchange", apply);
      document.removeEventListener("click", onClick);
    };
  }, []);

  useEffect(() => {
    if (!modal) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setModal(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modal]);

  return (
    <>
      <div className="hub-grid" style={{ marginBottom: 28 }}>
        {hubs.map((h) => (
          <div key={h.key} className="hub-card">
            <div className="hub-ico">{h.icon}</div>
            <div className="hub-title">{h.title}</div>
            <div className="hub-desc">{h.description}</div>
            <ul className="hub-feats">
              {h.features.map((f) => (
                <li key={f}>✓ {f}</li>
              ))}
            </ul>
            <button type="button" className="hub-btn" onClick={() => open(h.key)}>
              {h.buttonLabel}
            </button>
          </div>
        ))}
      </div>

      {council}

      <div className="banner-slot" role="button" tabIndex={0} onClick={() => open("banner")} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && open("banner")} id="banner">
        <div style={{ fontSize: 32 }}>📣</div>
        <div className="banner-slot-head">{bannerHeadline}</div>
        <div className="banner-slot-txt">{bannerText}</div>
        <button
          type="button"
          className="hub-btn"
          style={{ marginTop: 14 }}
          onClick={(e) => {
            e.stopPropagation();
            open("banner");
          }}
        >
          Liên hệ đặt banner
        </button>
      </div>

      {readerOpen && (
        <div ref={readerRef} id="tuyen-reader" style={{ marginTop: 40 }}>
          <div className="sec-label" style={{ marginBottom: 14 }}>
            Form ứng tuyển Reader
          </div>
          <div className="contact-split">
            <div className="form-box">
              <div className="form-title">🧑‍🎤 Nộp Đơn Ứng Tuyển Reader</div>
              <PartnerForm
                kind="reader"
                submitLabel="Nộp đơn ứng tuyển"
                rows={[
                  [{ name: "stage_name", label: "Tên nghệ danh / Reader name", required: true, placeholder: "VD: Luna, Stella, Butterfly..." }],
                  [
                    { name: "zodiac", label: "Cung hoàng đạo", placeholder: "VD: Scorpio, Pisces..." },
                    { name: "experience", label: "Số năm kinh nghiệm", type: "select", options: EXPERIENCE },
                  ],
                  [{ name: "deck", label: "Bộ bài sở trường", placeholder: "VD: Rider-Waite, Thoth, Wild Unknown..." }],
                  [{ name: "strengths", label: "Thế mạnh chuyên sâu", placeholder: "VD: Chuyên tình yêu, định hướng nghề, healing..." }],
                  [{ name: "social", label: "Link trang cá nhân / TikTok / Instagram", placeholder: "https://tiktok.com/@tenban" }],
                  [{ name: "zalo", label: "Số Zalo liên hệ", type: "tel", required: true, placeholder: "0912 xxx xxx" }],
                    [{ name: "email", label: "Email (tùy chọn, để nhận phản hồi)", type: "email", placeholder: "email@gmail.com" }],
                  [{ name: "bio", label: "Giới thiệu bản thân (tùy chọn)", type: "textarea", placeholder: "Chia sẻ hành trình học Tarot và điều bạn tin nhất về bộ bài..." }],
                ]}
              />
            </div>
            <div>
              <div className="ci-box">
                <div className="ci-title">📋 Quy trình tuyển dụng</div>
                <div className="flex flex-col gap-2.5 text-[12.5px] text-muted">
                  <div>1️⃣ Nộp form ứng tuyển hôm nay</div>
                  <div>2️⃣ Nhận lịch &quot;Phỏng vấn năng lượng&quot; sau 24h</div>
                  <div>3️⃣ Làm bài test trải bài giả định trực tuyến</div>
                  <div>4️⃣ Được cấp link affiliate cá nhân</div>
                  <div>5️⃣ Bắt đầu nhận lịch và kiếm thu nhập</div>
                </div>
              </div>
              <div className="ci-box">
                <div className="ci-title">💰 Thu nhập tiềm năng</div>
                <div className="text-[12.5px] leading-[1.7] text-muted">
                  {dailyIncome.sessions} buổi/ngày × {formatVnd(dailyIncome.price)} × {percent}% = <strong style={{ color: "var(--green)" }}>{formatVnd(dailyIncome.total)}/ngày</strong>
                  <br />
                  Chủ động hoàn toàn về lịch làm việc.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {academyOpen && (
        <div ref={academyRef} id="academy" style={{ marginTop: 40 }}>
          <div className="sec-label" style={{ marginBottom: 14 }}>
            XemTarot Academy
          </div>
          <div className="course-grid">
            {courses.map((c) => (
              <div key={c.id} className="course-card">
                {c.coverUrl ? (
                  <div className="course-cover">
                    <Image src={c.coverUrl} alt={c.name} fill sizes="(max-width: 900px) 100vw, 340px" className="object-cover" />
                  </div>
                ) : (
                  <div style={{ fontSize: 30, marginBottom: 11 }}>{c.icon}</div>
                )}
                <div style={{ fontFamily: "var(--pf)", fontSize: 15, fontWeight: 600, color: "var(--ink)", marginBottom: 3 }}>{c.name}</div>
                <div style={{ fontSize: 11, color: "var(--amb)", fontWeight: 600, marginBottom: 9 }}>Giảng viên: {c.teacher}</div>
                <div style={{ fontSize: 12.5, color: "var(--muted)", lineHeight: 1.65, marginBottom: 14 }}>{c.description}</div>
                <div style={{ fontFamily: "var(--pf)", fontSize: 20, fontWeight: 700, color: "var(--ora)", marginBottom: 12 }}>{c.price === 0 ? "Miễn phí" : formatVnd(c.price)}</div>
                <button type="button" className="btn-main" style={{ width: "100%", fontSize: 12.5, padding: 10 }} onClick={() => setModal({ kind: "academy", course: c.name })}>
                  Đăng ký khoá học
                </button>
              </div>
            ))}
            {courses.length === 0 && <p className="text-[13px] text-muted">Các khóa học sẽ sớm được cập nhật.</p>}
          </div>
        </div>
      )}

      {b2bOpen && (
        <div ref={b2bRef} id="b2b" style={{ marginTop: 40 }}>
          <div className="sec-label" style={{ marginBottom: 14 }}>
            Báo giá Reader sự kiện B2B
          </div>
          <div className="form-box" style={{ maxWidth: 560 }}>
            <div className="modal-title">🏢 Dịch Vụ Reader Sự Kiện</div>
            <div className="modal-sub">Báo giá trong 2 giờ làm việc. Phục vụ toàn quốc.</div>
            <PartnerForm
              kind="b2b"
              submitLabel="Yêu cầu báo giá"
              rows={[
                [{ name: "company", label: "Tên doanh nghiệp / Nhãn hàng", required: true, placeholder: "Công ty / Cửa hàng ABC" }],
                [
                  { name: "zalo", label: "Liên hệ", type: "tel", required: true, placeholder: "0912 xxx xxx" },
                  { name: "readers", label: "Số Reader cần", type: "select", options: ["3 Reader", "4 Reader", "5 Reader", "5+ Reader"] },
                ],
                [{ name: "email", label: "Email (tùy chọn, để nhận phản hồi)", type: "email", placeholder: "email@gmail.com" }],
                [{ name: "event_type", label: "Loại sự kiện", type: "select", options: B2B_EVENTS }],
                [{ name: "event_info", label: "Ngày tổ chức & Địa điểm", placeholder: "VD: 14/2/2026 · Vincom Đồng Khởi Q1 TP.HCM" }],
              ]}
            />
          </div>
        </div>
      )}

      {affiliateOpen && (
        <div ref={affiliateRef} id="affiliate" style={{ marginTop: 40 }}>
          <div className="sec-label" style={{ marginBottom: 14 }}>
            Đăng ký Affiliate &amp; Referral
          </div>
          <div className="form-box" style={{ maxWidth: 560 }}>
            <div className="modal-title">📢 Đăng ký Cộng tác viên Affiliate</div>
            <div className="modal-sub">Nhận link riêng, theo dõi doanh thu và thanh toán hoa hồng hàng tuần.</div>
            <PartnerForm
              kind="affiliate"
              submitLabel="Đăng ký CTV"
              rows={[
                [{ name: "name", label: "Họ tên / Nghệ danh", required: true, placeholder: "VD: Luna" }],
                [{ name: "zalo", label: "Số Zalo liên hệ", type: "tel", required: true, placeholder: "0912 xxx xxx" }],
                [{ name: "email", label: "Email (tùy chọn, để nhận phản hồi)", type: "email", placeholder: "email@gmail.com" }],
                [{ name: "channel", label: "Link kênh TikTok / Instagram / Facebook", placeholder: "https://tiktok.com/@tenban" }],
                [{ name: "note", label: "Bạn dự định giới thiệu XemTarot thế nào? (tùy chọn)", type: "textarea", placeholder: "Clip TikTok, livestream, bài viết..." }],
              ]}
            />
          </div>
        </div>
      )}

      {modal && (
        <div className="modal-overlay on" onClick={() => setModal(null)} role="presentation">
          <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="modal-close" onClick={() => setModal(null)} aria-label="Đóng">
              ×
            </button>
            {modal.kind === "banner" && (
              <>
                <div className="modal-title">📣 Đặt Banner Quảng Cáo</div>
                <div className="modal-sub">Chúng tôi gửi bảng giá và các vị trí còn trống qua Zalo.</div>
                <PartnerForm
                  kind="banner"
                  submitLabel="Gửi yêu cầu báo giá"
                  onDone={() => setModal(null)}
                  rows={[
                    [{ name: "company", label: "Tên doanh nghiệp / Nhãn hàng", required: true, placeholder: "Công ty / Cửa hàng ABC" }],
                    [{ name: "zalo", label: "Liên hệ", type: "tel", required: true, placeholder: "0912 xxx xxx" }],
                    [{ name: "email", label: "Email (tùy chọn, để nhận phản hồi)", type: "email", placeholder: "email@gmail.com" }],
                    [{ name: "message", label: "Nhu cầu quảng cáo (tùy chọn)", type: "textarea", placeholder: "Vị trí, thời gian, ngân sách dự kiến..." }],
                  ]}
                />
              </>
            )}
            {modal.kind === "academy" && (
              <>
                <div className="modal-title">🎓 Đăng ký khóa học</div>
                <div className="modal-sub">{modal.course}</div>
                <PartnerForm
                  kind="academy"
                  submitLabel="Đăng ký khoá học"
                  hidden={{ course: modal.course ?? "" }}
                  onDone={() => setModal(null)}
                  rows={[
                    [{ name: "name", label: "Họ tên", required: true, placeholder: "Nguyễn Thị A" }],
                    [{ name: "zalo", label: "Số Zalo liên hệ", type: "tel", required: true, placeholder: "0912 xxx xxx" }],
                    [{ name: "email", label: "Email (tùy chọn, để nhận phản hồi)", type: "email", placeholder: "email@gmail.com" }],
                    [{ name: "message", label: "Ghi chú (tùy chọn)", type: "textarea" }],
                  ]}
                />
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
