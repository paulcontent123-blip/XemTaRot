export const SITE = {
  name: "XemTarot",
  domain: "xemtarot.com.vn",
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "https://xemtarot.com.vn").replace(/\/$/, ""),
  description:
    "Bói bài Tarot online miễn phí: rút bài theo chủ đề tình yêu, công việc, tài chính, tra cứu ý nghĩa 78 lá bài Tarot.",
  locale: "vi_VN",
};

/** Bật lá ngược (reversed). Tắt thì mọi lá đều rút ra ở chiều xuôi. */
export const ENABLE_REVERSED = process.env.TAROT_ENABLE_REVERSED === "true";

export const NAV_LINKS = [
  { href: "/boi-bai-tarot", label: "Bói bài" },
  { href: "/trai-bai", label: "Trải bài" },
  { href: "/y-nghia-la-bai", label: "Ý nghĩa lá bài" },
  { href: "/ai-tarot", label: "AI Tarot" },
  { href: "/blog", label: "Blog" },
  { href: "/lien-he", label: "Liên hệ" },
];
