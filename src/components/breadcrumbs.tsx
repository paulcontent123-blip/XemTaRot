import Link from "next/link";
import { absoluteUrl } from "@/lib/seo";
import { JsonLd } from "./json-ld";

export type Crumb = { name: string; href: string };

/** Breadcrumb hiển thị + BreadcrumbList JSON-LD. Trang chủ được thêm tự động. */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  const all = [{ name: "Trang chủ", href: "/" }, ...items];
  return (
    <>
      <nav aria-label="Breadcrumb">
        <ol className="crumbs">
          {all.map((c, i) => (
            <li key={c.href} className="flex gap-1">
              {i > 0 && <span aria-hidden>›</span>}
              {i === all.length - 1 ? <span aria-current="page">{c.name}</span> : <Link href={c.href}>{c.name}</Link>}
            </li>
          ))}
        </ol>
      </nav>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: all.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: absoluteUrl(c.href) })),
        }}
      />
    </>
  );
}
