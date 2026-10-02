import "server-only";
import sanitizeHtml from "sanitize-html";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";

export type PostFormat = "markdown" | "html";
import type { TocItem } from "@/components/post-toc";

/** Ảnh trong bài do trình soạn tải lên Cloudinary (tài khoản của mình); không cho chèn ảnh từ nguồn khác. */
function ownImagePrefix() {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  return cloud ? `https://res.cloudinary.com/${cloud}/image/upload/` : null;
}

/** HTML từ trình soạn (hoặc từ Markdown cũ) → HTML an toàn: chỉ giữ các thẻ/thuộc tính trình soạn tạo ra. */
export function sanitizePostHtml(html: string, opts: { onlyOwnImages: boolean }) {
  const prefix = ownImagePrefix();
  return sanitizeHtml(html, {
    allowedTags: ["p", "br", "strong", "b", "em", "i", "u", "s", "h1", "h2", "h3", "ul", "ol", "li", "blockquote", "hr", "a", "img", "table", "thead", "tbody", "tfoot", "tr", "th", "td", "code", "pre"],
    allowedAttributes: {
      a: ["href", "target", "rel"],
      img: ["src", "alt", "title", "width", "height", "loading"],
      th: ["colspan", "rowspan"],
      td: ["colspan", "rowspan"],
      "*": ["style"],
    },
    allowedStyles: { "*": { "text-align": [/^(left|center|right|justify)$/] } },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedSchemesByTag: { img: ["https"] },
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", { rel: "noopener noreferrer" }, true),
      img: sanitizeHtml.simpleTransform("img", { loading: "lazy" }, true),
    },
    exclusiveFilter: (frame) => frame.tag === "img" && opts.onlyOwnImages && !(prefix && frame.attribs.src?.startsWith(prefix)),
  });
}

/** Markdown (bài viết cũ) → HTML. */
export function markdownToHtml(md: string) {
  return unified().use(remarkParse).use(remarkGfm).use(remarkRehype).use(rehypeStringify).processSync(md).toString();
}

/** Nội dung lưu trong database → HTML đã làm sạch (dùng cho cả trang công khai lẫn nạp vào trình soạn). */
export function toSafeHtml(content: string, format: PostFormat) {
  return format === "markdown" ? sanitizePostHtml(markdownToHtml(content), { onlyOwnImages: false }) : sanitizePostHtml(content, { onlyOwnImages: true });
}

/** Số ký tự chữ (không tính thẻ HTML) — để xác định "nội dung mỏng". */
export function plainTextLength(content: string, format: PostFormat) {
  return (format === "html" ? decodeEntities(content.replace(/<[^>]*>/g, "")) : content).trim().length;
}

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };
const decodeEntities = (s: string) => s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITIES[m] ?? m);

function slugify(s: string) {
  return (
    s
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "muc"
  );
}

/**
 * Chuẩn bị nội dung để hiển thị: H1 trong bài hạ thành H2 (trang đã có H1 là tiêu đề bài, tốt cho SEO),
 * gắn id cho H2/H3 và trả về danh sách mục lục.
 */
export function renderPostContent(content: string, format: PostFormat): { html: string; toc: TocItem[] } {
  const base = toSafeHtml(content, format).replace(/<h1(\s|>)/g, "<h2$1").replace(/<\/h1>/g, "</h2>");
  const toc: TocItem[] = [];
  const used = new Map<string, number>();
  const html = base.replace(/<(h2|h3)([^>]*)>([\s\S]*?)<\/\1>/g, (whole, tag: string, attrs: string, inner: string) => {
    const text = decodeEntities(inner.replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();
    if (!text) return whole;
    const s = slugify(text);
    const n = (used.get(s) ?? 0) + 1;
    used.set(s, n);
    const id = n === 1 ? s : `${s}-${n}`;
    toc.push({ level: tag === "h2" ? 2 : 3, id, text });
    return `<${tag}${attrs} id="${id}">${inner}</${tag}>`;
  });
  return { html, toc };
}
