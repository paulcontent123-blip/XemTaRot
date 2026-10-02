"use client";

import Image from "next/image";
import { useRef, useState, useTransition } from "react";
import { removeCardImageAction, saveCardImageAction, signCardImageUploadAction } from "@/lib/actions/card-image";

const MAX_BYTES = 5 * 1024 * 1024;
const TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Ô ảnh của một lá bài: xem trước, tải ảnh lên Cloudinary (trực tiếp từ trình duyệt), thay ảnh, xóa ảnh. */
export function CardImageCell({ slug, nameEn, nameVi, imageUrl }: { slug: string; nameEn: string; nameVi: string; imageUrl: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(imageUrl);
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);
  const [busy, startBusy] = useTransition();

  function upload(file: File) {
    setMsg(null);
    if (!TYPES.includes(file.type)) return setMsg({ text: "Chỉ nhận ảnh JPG, PNG hoặc WebP.", err: true });
    if (file.size > MAX_BYTES) return setMsg({ text: "Ảnh quá lớn (tối đa 5MB).", err: true });

    startBusy(async () => {
      try {
        const s = await signCardImageUploadAction(slug);
        const form = new FormData();
        form.set("file", file);
        form.set("api_key", s.apiKey);
        form.set("timestamp", String(s.timestamp));
        form.set("signature", s.signature);
        form.set("public_id", s.public_id);
        form.set("overwrite", String(s.overwrite));
        form.set("invalidate", String(s.invalidate));
        form.set("allowed_formats", s.allowed_formats);
        const res = await fetch(`https://api.cloudinary.com/v1_1/${s.cloudName}/image/upload`, { method: "POST", body: form });
        const data = (await res.json()) as { secure_url?: string; error?: { message: string } };
        if (!res.ok || !data.secure_url) return setMsg({ text: data.error?.message ?? "Tải ảnh lên không thành công.", err: true });
        const saved = await saveCardImageAction(slug, data.secure_url);
        if (!saved.ok) return setMsg({ text: saved.error ?? "Lưu không thành công.", err: true });
        setUrl(data.secure_url);
        setMsg({ text: "Đã lưu ảnh." });
      } catch (e) {
        console.error(e);
        setMsg({ text: "Có lỗi khi tải ảnh, vui lòng thử lại.", err: true });
      }
    });
  }

  function remove() {
    if (!confirm(`Xóa ảnh lá ${nameEn}?`)) return;
    setMsg(null);
    startBusy(async () => {
      const res = await removeCardImageAction(slug);
      if (!res.ok) return setMsg({ text: res.error ?? "Xóa không thành công.", err: true });
      setUrl(null);
      setMsg({ text: "Đã xóa ảnh." });
    });
  }

  return (
    <div className="dcard flex flex-col items-center gap-2 text-center" style={{ padding: 12 }}>
      <div className="relative overflow-hidden rounded-lg border border-border bg-bg2" style={{ width: 96, height: 160 }}>
        {url ? (
          <Image src={url} alt={nameEn} fill sizes="96px" className="object-cover" />
        ) : (
          <span className="flex h-full items-center justify-center text-[11px] text-faint">Chưa có ảnh</span>
        )}
      </div>
      <div>
        <div className="text-[12.5px] font-semibold text-ink">{nameEn}</div>
        <div className="text-[11px] text-muted">{nameVi}</div>
      </div>
      <input
        ref={input}
        type="file"
        accept={TYPES.join(",")}
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = ""; // cho phép chọn lại cùng một file
          if (f) upload(f);
        }}
      />
      <div className="flex gap-1.5">
        <button type="button" className="act-btn" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "Đang xử lý…" : url ? "Thay ảnh" : "Tải ảnh"}
        </button>
        {url && !busy && (
          <button type="button" className="act-btn act-del" onClick={remove}>
            Xóa
          </button>
        )}
      </div>
      {msg && (
        <p role="status" className={`text-[11px] ${msg.err ? "text-rose" : "text-muted"}`}>
          {msg.text}
        </p>
      )}
    </div>
  );
}
