"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { savePostAction } from "@/lib/actions/post-admin";
import { checkPostImage, POST_IMAGE_TYPES as TYPES, uploadPostImage } from "@/lib/upload-post-image";
import { RichEditor } from "./rich-editor";

type Option = { value: string; label: string };
export type PostEditorValues = {
  id?: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverUrl: string;
  categorySlug: string;
  related: string[];
  metaTitle: string;
  metaDescription: string;
  status: "draft" | "published";
  publishedAt: string; // datetime-local, giờ Việt Nam
};

/** "Tarot & Chiêm tinh" → "tarot-chiem-tinh" */
function slugify(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

/** Trình soạn bài: form + Markdown có xem trước + tải ảnh bìa lên Cloudinary. */
export function PostEditor({ initial, categories, cards, deleteSlot }: { initial: PostEditorValues; categories: Option[]; cards: Option[]; deleteSlot?: React.ReactNode }) {
  const [title, setTitle] = useState(initial.title);
  const [slug, setSlug] = useState(initial.slug);
  const [slugTouched, setSlugTouched] = useState(!!initial.id);
  const [cover, setCover] = useState(initial.coverUrl);
  const [coverMsg, setCoverMsg] = useState<{ text: string; err?: boolean } | null>(null);
  const [busy, startBusy] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  function uploadCover(file: File) {
    setCoverMsg(null);
    const bad = checkPostImage(file);
    if (bad) return setCoverMsg({ text: bad, err: true });
    startBusy(async () => {
      try {
        setCover(await uploadPostImage(file));
        setCoverMsg({ text: "Đã tải ảnh lên. Bấm Lưu bài để áp dụng." });
      } catch (e) {
        console.error(e);
        setCoverMsg({ text: e instanceof Error ? e.message : "Có lỗi khi tải ảnh, vui lòng thử lại.", err: true });
      }
    });
  }

  return (
    <div style={{ maxWidth: 900 }}>
      <form action={savePostAction} className="form-box" style={{ margin: 0 }}>
        {initial.id && <input type="hidden" name="id" value={initial.id} />}
        <input type="hidden" name="cover_url" value={cover} />

        <div className="fg">
          <label htmlFor="title">Tiêu đề *</label>
          <input
            id="title"
            name="title"
            value={title}
            required
            maxLength={200}
            onChange={(e) => {
              setTitle(e.target.value);
              if (!slugTouched) setSlug(slugify(e.target.value));
            }}
          />
        </div>
        <div className="fg2">
          <div className="fg">
            <label htmlFor="slug">Đường dẫn (slug) *</label>
            <input
              id="slug"
              name="slug"
              value={slug}
              required
              maxLength={120}
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value);
              }}
            />
            <span className="text-[11px] text-muted">/blog/{slug || "…"} — đổi slug bài đã đăng sẽ làm link cũ (và thứ hạng Google) mất.</span>
          </div>
          <div className="fg">
            <label htmlFor="category_slug">Danh mục</label>
            <select id="category_slug" name="category_slug" defaultValue={initial.categorySlug}>
              <option value="">— Không có —</option>
              {categories.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="fg">
          <label htmlFor="excerpt">Tóm tắt (hiện dưới tiêu đề và ở danh sách blog)</label>
          <textarea id="excerpt" name="excerpt" rows={2} maxLength={500} defaultValue={initial.excerpt} />
        </div>

        <div className="fg">
          <span className="fg-label">Ảnh bìa</span>
          <div className="flex items-start gap-3">
            <div className="relative overflow-hidden rounded-lg border border-border bg-bg2" style={{ width: 160, height: 84 }}>
              {cover ? <Image src={cover} alt="Ảnh bìa" fill sizes="160px" className="object-cover" /> : <span className="flex h-full items-center justify-center text-[11px] text-faint">Chưa có ảnh</span>}
            </div>
            <div className="flex flex-col gap-1.5">
              <input
                ref={fileRef}
                type="file"
                accept={TYPES.join(",")}
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) uploadCover(f);
                }}
              />
              <div className="flex gap-2">
                <button type="button" className="act-btn" disabled={busy} onClick={() => fileRef.current?.click()}>
                  {busy ? "Đang tải…" : cover ? "Thay ảnh" : "Tải ảnh lên"}
                </button>
                {cover && !busy && (
                  <button type="button" className="act-btn act-del" onClick={() => setCover("")}>
                    Bỏ ảnh
                  </button>
                )}
              </div>
              <span className="text-[11px] text-muted">Ảnh ngang 1200×630, JPG/PNG/WebP tối đa 5MB, lưu trên Cloudinary.</span>
              {coverMsg && <span className={`text-[11.5px] ${coverMsg.err ? "text-rose" : "text-muted"}`}>{coverMsg.text}</span>}
            </div>
          </div>
        </div>

        <div className="fg">
          <span className="fg-label">Nội dung</span>
          <RichEditor name="content" initialHtml={initial.content} />
        </div>

        <div className="fg">
          <label htmlFor="related">Lá bài liên quan (giữ Ctrl để chọn nhiều — hiện link ở cuối bài, đồng thời bài xuất hiện ở trang lá bài đó)</label>
          <select id="related" name="related" multiple size={6} defaultValue={initial.related}>
            {cards.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div className="fg2">
          <div className="fg">
            <label htmlFor="meta_title">Meta title (SEO, để trống = dùng tiêu đề)</label>
            <input id="meta_title" name="meta_title" defaultValue={initial.metaTitle} maxLength={120} />
          </div>
          <div className="fg">
            <label htmlFor="meta_description">Meta description (SEO)</label>
            <input id="meta_description" name="meta_description" defaultValue={initial.metaDescription} maxLength={300} />
          </div>
        </div>

        <div className="fg2">
          <div className="fg">
            <label htmlFor="status">Trạng thái</label>
            <select id="status" name="status" defaultValue={initial.status}>
              <option value="draft">Nháp (chỉ admin/editor thấy)</option>
              <option value="published">Đã đăng</option>
            </select>
          </div>
          <div className="fg">
            <label htmlFor="published_at">Ngày đăng (giờ Việt Nam)</label>
            <input id="published_at" name="published_at" type="datetime-local" defaultValue={initial.publishedAt} />
            <span className="text-[11px] text-muted">Để trống = đăng ngay khi lưu. Chọn giờ trong tương lai để hẹn giờ đăng.</span>
          </div>
        </div>

        <div className="mt-2 flex items-center gap-3">
          <button className="btn-main">Lưu bài</button>
          <Link href="/admin/blog" className="btn-ghost">
            Quay lại
          </Link>
        </div>
      </form>
      {/* Form xóa nằm ngoài form lưu: HTML không cho lồng <form> trong <form>. */}
      {deleteSlot && <div className="mt-3 flex justify-end">{deleteSlot}</div>}
    </div>
  );
}
