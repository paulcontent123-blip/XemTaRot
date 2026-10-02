"use client";

import Link from "next/link";
import { useActionState } from "react";
import { saveMeaningAction, type MeaningFormState } from "@/lib/actions/meaning";

type Option = { value: string; label: string };
type Values = { cardSlug: string; topic: string; orientation: string; content: string };

/** Form thêm/sửa lời giải. Khi sửa, lá bài + chủ đề + chiều là khóa nên bị khóa (đổi khóa = xóa rồi thêm mới). */
export function MeaningForm({ mode, cards, topics, initial }: { mode: "create" | "update"; cards: Option[]; topics: Option[]; initial: Values }) {
  const [state, action, pending] = useActionState(saveMeaningAction.bind(null, mode), {} as MeaningFormState);
  const v = state.values ?? initial;
  const locked = mode === "update";
  const err = state.fieldErrors ?? {};

  return (
    <form action={action} className="form-box" style={{ maxWidth: 760 }}>
      {state.error && (
        <p role="alert" className="mb-3 text-[13px] text-rose">
          {state.error}
        </p>
      )}
      {/* select bị disabled không gửi giá trị đi → khi khóa, gửi bằng input ẩn. */}
      {locked && (
        <>
          <input type="hidden" name="cardSlug" value={v.cardSlug} />
          <input type="hidden" name="topic" value={v.topic} />
          <input type="hidden" name="orientation" value={v.orientation} />
        </>
      )}
      <div className="fg">
        <label htmlFor="cardSlug">Lá bài</label>
        <select id="cardSlug" name={locked ? undefined : "cardSlug"} defaultValue={v.cardSlug} disabled={locked} aria-invalid={!!err.cardSlug}>
          <option value="">— Chọn lá bài —</option>
          {cards.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        {err.cardSlug && <span className="fg-err">{err.cardSlug}</span>}
      </div>
      <div className="fg2">
        <div className="fg">
          <label htmlFor="topic">Chủ đề</label>
          <select id="topic" name={locked ? undefined : "topic"} defaultValue={v.topic} disabled={locked} aria-invalid={!!err.topic}>
            <option value="">— Chọn chủ đề —</option>
            {topics.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          {err.topic && <span className="fg-err">{err.topic}</span>}
        </div>
        <div className="fg">
          <label htmlFor="orientation">Chiều lá bài</label>
          <select id="orientation" name={locked ? undefined : "orientation"} defaultValue={v.orientation} disabled={locked}>
            <option value="upright">Xuôi</option>
            <option value="reversed">Ngược</option>
          </select>
        </div>
      </div>
      <div className="fg">
        <label htmlFor="content">Lời giải</label>
        <textarea id="content" name="content" rows={10} defaultValue={v.content} aria-invalid={!!err.content} required style={{ lineHeight: 1.7 }} />
        {err.content && <span className="fg-err">{err.content}</span>}
      </div>
      <div className="mt-4 flex items-center gap-3">
        <button className="btn-main" disabled={pending}>
          {pending ? "Đang lưu…" : mode === "create" ? "Thêm lời giải" : "Lưu thay đổi"}
        </button>
        <Link href="/admin/loi-giai" className="btn-ghost">
          Hủy
        </Link>
      </div>
    </form>
  );
}
