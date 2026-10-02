"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createFeedbackAction } from "@/lib/actions/account";

const CATEGORIES: [string, string][] = [
  ["no_show", "Reader không vào phòng / không liên hệ"],
  ["quality", "Chất lượng buổi xem"],
  ["payment", "Thanh toán / hoàn tiền"],
  ["technical", "Lỗi kỹ thuật"],
  ["other", "Vấn đề khác"],
];

/** Nút «Phản hồi» + biểu mẫu báo vấn đề cần giải quyết. bookingId = null → phản hồi chung (không gắn lịch). */
export function FeedbackButton({ bookingId, defaultCategory = "other", label = "💬 Phản hồi", primary = false }: { bookingId: string | null; defaultCategory?: string; label?: string; primary?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState(defaultCategory);
  const [content, setContent] = useState("");
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();

  function submit() {
    if (content.trim().length < 10) return setErr("Vui lòng mô tả từ 10 ký tự trở lên.");
    setErr("");
    start(async () => {
      const res = await createFeedbackAction(bookingId, category, content);
      if (res.ok) {
        setDone(true);
        setContent("");
        router.refresh();
      } else setErr(res.error);
    });
  }

  if (!open) {
    return (
      <button
        type="button"
        className={primary ? "btn-ghost" : "act-btn"}
        style={primary ? { padding: "9px 18px", fontSize: 13 } : undefined}
        onClick={() => {
          setDone(false);
          setOpen(true);
        }}
      >
        {label}
      </button>
    );
  }

  return (
    <div className="rate-box" style={{ textAlign: "left" }}>
      <div className="rate-title">{bookingId ? "Phản ánh vấn đề về buổi xem này" : "Gửi phản hồi cho XemTarot"}</div>
      {done ? (
        <>
          <p className="text-[12.5px] text-ink2">Đã gửi phản hồi. Chúng tôi sẽ xem xét và trả lời bạn trong mục «Phản hồi của bạn» bên dưới.</p>
          <div className="mt-2 flex justify-end">
            <button type="button" className="btn-ghost" style={{ padding: "7px 16px", fontSize: 12.5 }} onClick={() => setOpen(false)}>
              Đóng
            </button>
          </div>
        </>
      ) : (
        <>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="rate-select" aria-label="Loại vấn đề">
            {CATEGORIES.map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <textarea value={content} onChange={(e) => setContent(e.target.value)} maxLength={1000} rows={4} placeholder="Mô tả vấn đề bạn gặp phải để chúng tôi hỗ trợ nhanh nhất…" />
          <div className="rate-foot">
            <span className="text-[11px] text-muted">{content.length}/1000 · Chỉ ban quản trị xem được nội dung này.</span>
          </div>
          {err && (
            <p role="alert" className="mt-1 text-[12px] text-rose">
              {err}
            </p>
          )}
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" className="btn-ghost" style={{ padding: "7px 16px", fontSize: 12.5 }} onClick={() => setOpen(false)} disabled={pending}>
              Hủy
            </button>
            <button type="button" className="btn-main" style={{ padding: "7px 18px", fontSize: 12.5 }} onClick={submit} disabled={pending}>
              {pending ? "Đang gửi…" : "Gửi phản hồi"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
