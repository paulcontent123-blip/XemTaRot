"use client";

import Image from "next/image";
import { useRef, useState, useTransition } from "react";
import { signPartnerImageUploadAction } from "@/lib/actions/partner-image";
import { checkPostImage, POST_IMAGE_TYPES, uploadSignedImage } from "@/lib/upload-post-image";

/** Ô chọn ảnh lên Cloudinary (thư mục xemtarot/partners): hiện ảnh hiện tại, tải ảnh mới, bỏ ảnh. Giá trị gửi qua ô ẩn `name` (URL https). */
export function ImageUploadField({ name, label, initialUrl, round = false, hint }: { name: string; label: string; initialUrl: string; round?: boolean; hint?: string }) {
  const [url, setUrl] = useState(initialUrl);
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);
  const [busy, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  function upload(file: File) {
    setMsg(null);
    const bad = checkPostImage(file);
    if (bad) return setMsg({ text: bad, err: true });
    start(async () => {
      try {
        setUrl(await uploadSignedImage(file, await signPartnerImageUploadAction()));
        setMsg({ text: "Đã tải ảnh lên Cloudinary. Bấm Lưu để áp dụng." });
      } catch (e) {
        console.error(e);
        setMsg({ text: e instanceof Error ? e.message : "Có lỗi khi tải ảnh, vui lòng thử lại.", err: true });
      }
    });
  }

  return (
    <div className="fg">
      <span className="fg-label">{label}</span>
      <input type="hidden" name={name} value={url} />
      <div className="flex items-start gap-3">
        <div className={`relative overflow-hidden border border-border bg-bg2 ${round ? "rounded-full" : "rounded-lg"}`} style={{ width: round ? 84 : 160, height: round ? 84 : 90 }}>
          {url ? <Image src={url} alt={label} fill sizes="160px" className="object-cover" /> : <span className="flex h-full items-center justify-center px-1 text-center text-[11px] text-faint">Chưa có ảnh</span>}
        </div>
        <div className="flex flex-col gap-1.5">
          <input
            ref={fileRef}
            type="file"
            accept={POST_IMAGE_TYPES.join(",")}
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) upload(f);
            }}
          />
          <div className="flex gap-2">
            <button type="button" className="act-btn" disabled={busy} onClick={() => fileRef.current?.click()}>
              {busy ? "Đang tải…" : url ? "Thay ảnh" : "Tải ảnh lên"}
            </button>
            {url && !busy && (
              <button type="button" className="act-btn act-del" onClick={() => setUrl("")}>
                Bỏ ảnh
              </button>
            )}
          </div>
          <span className="text-[11px] text-muted">{hint ?? "JPG/PNG/WebP tối đa 5MB, lưu trên Cloudinary."}</span>
          {msg && <span className={`text-[11.5px] ${msg.err ? "text-rose" : "text-muted"}`}>{msg.text}</span>}
        </div>
      </div>
    </div>
  );
}
