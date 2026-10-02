"use client";

import Image from "@tiptap/extension-image";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import TextAlign from "@tiptap/extension-text-align";
import { TextSelection } from "@tiptap/pm/state";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useRef, useState } from "react";
import { TocList, type TocItem } from "@/components/post-toc";
import { checkPostImage, POST_IMAGE_TYPES, uploadPostImage } from "@/lib/upload-post-image";

export const MIN_INDEXABLE_CHARS = 600; // khớp với isThinPost() ở trang blog công khai

type Block = "h1" | "h2" | "h3" | "p";

/**
 * Đổi kiểu khối chỉ cho PHẦN ĐƯỢC CHỌN: tách đoạn tại hai đầu vùng chọn rồi mới đổi kiểu đoạn ở giữa
 * (một dòng 10 từ, chọn 5 từ → chỉ 5 từ đó thành tiêu đề, phần còn lại giữ nguyên). Không chọn gì → đổi cả khối đang đặt con trỏ.
 * Bấm lại đúng kiểu đang áp dụng thì trả về đoạn văn thường.
 */
function applyBlock(editor: Editor, kind: Block) {
  const level = kind === "p" ? 0 : Number(kind[1]);
  editor
    .chain()
    .focus()
    .command(({ tr, state }) => {
      const { from, to } = state.selection;
      let start = from;
      let end = to;
      if (from !== to) {
        const $from = tr.doc.resolve(from);
        const $to = tr.doc.resolve(to);
        // Tách ở cuối trước để vị trí `from` không bị lệch.
        if ($to.parent.isTextblock && $to.parentOffset < $to.parent.content.size) tr.split(to);
        if ($from.parent.isTextblock && $from.parentOffset > 0) {
          tr.split(from);
          start = from + 2;
          end = to + 2;
        }
      }
      let allTarget = true;
      tr.doc.nodesBetween(start, end, (node) => {
        if (!node.isTextblock) return;
        const isTarget = level === 0 ? node.type.name === "paragraph" : node.type.name === "heading" && node.attrs.level === level;
        if (!isTarget) allTarget = false;
      });
      const toParagraph = level === 0 || allTarget;
      const type = toParagraph ? state.schema.nodes.paragraph : state.schema.nodes.heading;
      tr.setBlockType(start, end, type, toParagraph ? undefined : { level });
      tr.setSelection(TextSelection.create(tr.doc, start, end));
      return true;
    })
    .run();
}

function Btn({ label, title, active, disabled, onClick }: { label: React.ReactNode; title?: string; active?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      className={`rte-btn${active ? " on" : ""}`}
      // Giữ nguyên vùng chọn trong trình soạn khi bấm nút.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

/** Trình soạn WYSIWYG (TipTap): định dạng chữ, tiêu đề theo vùng chọn, danh sách, căn lề, ảnh (Cloudinary), liên kết, bảng, chế độ HTML. Gửi HTML qua ô ẩn `name`. */
export function RichEditor({ name, initialHtml }: { name: string; initialHtml: string }) {
  const [html, setHtml] = useState(initialHtml);
  const [htmlMode, setHtmlMode] = useState(false);
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: false, autolink: true } }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Image.configure({ HTMLAttributes: { loading: "lazy" } }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
    ],
    content: initialHtml,
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    editorProps: { attributes: { class: "prose-post rte-area", "aria-label": "Nội dung bài viết" } },
    onUpdate: ({ editor: e }) => setHtml(e.getHTML()),
  });

  if (!editor) return (
      <div className="rte rte-loading">
        <input type="hidden" name={name} value={html} />
        Đang tải trình soạn…
      </div>
    );

  const text = editor.getText({ blockSeparator: " " }).trim();
  const words = text ? text.split(/\s+/).length : 0;
  let headings = 0;
  editor.state.doc.descendants((n) => {
    if (n.type.name === "heading") headings += 1;
  });
  // Mục lục xem trước: cùng quy tắc với trang bài viết (H1 tính như H2).
  const toc: TocItem[] = [];
  editor.state.doc.descendants((n, pos) => {
    if (n.type.name !== "heading" || !n.textContent.trim()) return;
    toc.push({ level: n.attrs.level === 3 ? 3 : 2, id: `h-${pos}`, text: n.textContent.trim() });
  });
  const minutes = Math.max(1, Math.round(words / 200));
  const chars = text.length;

  function toggleHtml() {
    if (htmlMode) {
      editor!.commands.setContent(html, { emitUpdate: false });
      setHtml(editor!.getHTML());
    }
    setHtmlMode(!htmlMode);
  }

  function setLink() {
    const e = editor!;
    const prev = (e.getAttributes("link").href as string | undefined) ?? "";
    const input = window.prompt("Nhập đường dẫn (để trống để gỡ liên kết):", prev || "https://");
    if (input === null) return;
    const url = input.trim();
    if (!url || url === "https://") return void e.chain().focus().extendMarkRange("link").unsetLink().run();
    const href = /^(https?:\/\/|mailto:|tel:|\/|#)/i.test(url) ? url : `https://${url}`;
    if (e.state.selection.empty && !e.isActive("link")) {
      e.chain().focus().insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] }).run();
    } else {
      e.chain().focus().extendMarkRange("link").setLink({ href }).run();
    }
  }

  async function onPickImage(file: File) {
    setMsg(null);
    const bad = checkPostImage(file);
    if (bad) return setMsg({ text: bad, err: true });
    setUploading(true);
    try {
      const src = await uploadPostImage(file);
      const alt = window.prompt("Mô tả ảnh (alt — tốt cho SEO và người khiếm thị):", "") ?? "";
      editor!.chain().focus().setImage({ src, alt: alt.trim() }).run();
      setMsg({ text: "Đã tải ảnh lên Cloudinary và chèn vào bài." });
    } catch (e) {
      console.error(e);
      setMsg({ text: e instanceof Error ? e.message : "Có lỗi khi tải ảnh, vui lòng thử lại.", err: true });
    } finally {
      setUploading(false);
    }
  }

  const inTable = editor.isActive("table");
  const align = (a: "left" | "center" | "right") => editor.chain().focus().setTextAlign(a).run();

  return (
    <div className="rte">
      <input type="hidden" name={name} value={html} />

      <div className="rte-top">
        <span className="rte-stats">
          {words} từ · {headings} tiêu đề mục · ~{minutes} phút đọc
        </span>
        <div className="rte-row">
          <Btn label="↶" title="Hoàn tác" disabled={htmlMode || !editor.can().undo()} onClick={() => editor.chain().focus().undo().run()} />
          <Btn label="↷" title="Làm lại" disabled={htmlMode || !editor.can().redo()} onClick={() => editor.chain().focus().redo().run()} />
          <Btn label="</> HTML" active={htmlMode} onClick={toggleHtml} />
        </div>
      </div>

      {!htmlMode && (
        <div className="rte-bar" role="toolbar" aria-label="Định dạng">
          <div className="rte-row">
            <Btn label={<b>B</b>} title="Đậm" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()} />
            <Btn label={<i>I</i>} title="Nghiêng" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()} />
            <Btn label={<u>U</u>} title="Gạch chân" active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()} />
            <Btn label="H1" title="Tiêu đề 1 (chỉ phần đang chọn)" active={editor.isActive("heading", { level: 1 })} onClick={() => applyBlock(editor, "h1")} />
            <Btn label="H2" title="Tiêu đề 2 (chỉ phần đang chọn)" active={editor.isActive("heading", { level: 2 })} onClick={() => applyBlock(editor, "h2")} />
            <Btn label="H3" title="Tiêu đề 3 (chỉ phần đang chọn)" active={editor.isActive("heading", { level: 3 })} onClick={() => applyBlock(editor, "h3")} />
            <Btn label="¶" title="Đoạn văn thường" active={editor.isActive("paragraph")} onClick={() => applyBlock(editor, "p")} />
          </div>
          <div className="rte-row">
            <Btn label="• List" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()} />
            <Btn label="1. List" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()} />
            <Btn label="Trái" active={editor.isActive({ textAlign: "left" })} onClick={() => align("left")} />
            <Btn label="Giữa" active={editor.isActive({ textAlign: "center" })} onClick={() => align("center")} />
            <Btn label="Phải" active={editor.isActive({ textAlign: "right" })} onClick={() => align("right")} />
          </div>
          <div className="rte-row">
            <input
              ref={fileRef}
              type="file"
              accept={POST_IMAGE_TYPES.join(",")}
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void onPickImage(f);
              }}
            />
            <Btn label={uploading ? "⏳ Đang tải…" : "🖼 Chọn ảnh"} disabled={uploading} onClick={() => fileRef.current?.click()} />
            <Btn label="🔗 Liên kết" active={editor.isActive("link")} onClick={setLink} />
            <Btn label="▦ Chèn bảng" onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} />
            <Btn label="❝ Quote" active={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()} />
            <Btn label="— Kẻ ngang" onClick={() => editor.chain().focus().setHorizontalRule().run()} />
            <Btn label="× Xoá định dạng" onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().unsetTextAlign().run()} />
          </div>
          {inTable && (
            <div className="rte-row">
              <Btn label="+ Hàng" onClick={() => editor.chain().focus().addRowAfter().run()} />
              <Btn label="+ Cột" onClick={() => editor.chain().focus().addColumnAfter().run()} />
              <Btn label="− Hàng" onClick={() => editor.chain().focus().deleteRow().run()} />
              <Btn label="− Cột" onClick={() => editor.chain().focus().deleteColumn().run()} />
              <Btn label="Xóa bảng" onClick={() => editor.chain().focus().deleteTable().run()} />
            </div>
          )}
        </div>
      )}

      {msg && <p className={`rte-msg ${msg.err ? "text-rose" : "text-muted"}`}>{msg.text}</p>}

      {htmlMode ? (
        <textarea className="rte-html" value={html} onChange={(e) => setHtml(e.target.value)} spellCheck={false} aria-label="Mã HTML của bài viết" />
      ) : (
        <EditorContent editor={editor} />
      )}

      <div className="rte-toc">
        <div className="toc toc-preview">
          <div className="toc-title">
            🔎 Xem trước mục lục <span className="toc-pill">cập nhật trực tiếp</span>
          </div>
          {toc.length > 0 ? <TocList items={toc} links={false} /> : <p className="toc-empty">Chưa có tiêu đề. Chọn chữ rồi bấm H2 / H3 để tạo mục lục.</p>}
        </div>
      </div>

      <div className={`rte-foot ${chars < MIN_INDEXABLE_CHARS ? "text-rose" : "text-muted"}`}>
        {chars} ký tự
        {chars < MIN_INDEXABLE_CHARS && ` — bài dưới ${MIN_INDEXABLE_CHARS} ký tự bị coi là nội dung mỏng: không vào sitemap và đặt noindex.`}
      </div>
    </div>
  );
}
