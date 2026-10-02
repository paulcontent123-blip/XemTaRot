"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { rateBookingAction } from "@/lib/actions/account";

const LABELS = ["", "Chưa hài lòng", "Tạm được", "Hài lòng", "Rất tốt", "Tuyệt vời"];

export function StarsRow({ value, className = "" }: { value: number; className?: string }) {
  return (
    <span className={`star-row ${className}`} aria-label={`${value} trên 5 sao`}>
      {"★".repeat(value)}
      <span className="off">{"★".repeat(5 - value)}</span>
    </span>
  );
}

/**
 * Đánh giá buổi xem sau khi đã qua giờ: chưa chấm → nút «Đánh giá» mở ô chọn sao + nhận xét; đã chấm → hiện số sao.
 * Tích «Reader không vào phòng» → nhận xét bắt buộc, đánh giá được giữ lại cho admin xem xét (không hiện công khai).
 */
export function RateBooking({ id, readerName, stars, canRate }: { id: string; readerName: string; stars: number | null; canRate: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [noShow, setNoShow] = useState(false);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();

  if (stars) {
    return (
      <div className="text-right">
        <StarsRow value={stars} />
        <div className="text-[11px] text-muted">Bạn đã đánh giá</div>
      </div>
    );
  }
  if (!canRate) return null;

  function submit() {
    if (!pick) return setErr("Hãy chọn số sao.");
    if (noShow && comment.trim().length < 5) return setErr("Vui lòng mô tả ngắn gọn để chúng tôi kiểm tra.");
    setErr("");
    start(async () => {
      const res = await rateBookingAction(id, pick, comment, noShow);
      if (res.ok) {
        setOpen(false);
        router.refresh();
      } else setErr(res.error);
    });
  }

  if (!open) {
    return (
      <button type="button" className="act-btn" onClick={() => setOpen(true)}>
        ⭐ Đánh giá
      </button>
    );
  }

  const shown = hover || pick;
  return (
    <div className="rate-box">
      <div className="rate-title">Buổi xem với {readerName} thế nào?</div>
      <div className="rate-pick" role="radiogroup" aria-label="Chọn số sao" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={pick === n} aria-label={`${n} sao`} className={n <= shown ? "on" : ""} onMouseEnter={() => setHover(n)} onClick={() => setPick(n)}>
            ★
          </button>
        ))}
        <span className="rate-label">{LABELS[shown]}</span>
      </div>
      <label className="rate-noshow">
        <input type="checkbox" checked={noShow} onChange={(e) => setNoShow(e.target.checked)} /> Reader không vào phòng / không liên hệ trong giờ hẹn
      </label>
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        maxLength={500}
        rows={3}
        placeholder={noShow ? "Mô tả: bạn chờ ở đâu, từ mấy giờ, đã nhắn gì… (bắt buộc)" : "Chia sẻ cảm nhận của bạn (tùy chọn)…"}
      />
      <div className="rate-foot">
        <span className="text-[11px] text-muted">
          {noShow ? "Đánh giá này sẽ được admin xem xét trước, không hiện công khai." : `${comment.length}/500 · Nhận xét hiển thị công khai cùng tên gọi của bạn.`}
        </span>
      </div>
      {err && (
        <p role="alert" className="mt-1 text-[12px] text-rose">
          {err}
        </p>
      )}
      <div className="mt-2 flex justify-end gap-2">
        <button type="button" className="btn-ghost" style={{ padding: "7px 16px", fontSize: 12.5 }} onClick={() => setOpen(false)} disabled={pending}>
          Để sau
        </button>
        <button type="button" className="btn-main" style={{ padding: "7px 18px", fontSize: 12.5 }} onClick={submit} disabled={pending}>
          {pending ? "Đang gửi…" : "Gửi đánh giá"}
        </button>
      </div>
    </div>
  );
}
