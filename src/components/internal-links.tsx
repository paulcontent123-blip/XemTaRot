import Link from "next/link";

/** Khối liên kết nội bộ dạng "pill" (giúp Google đi hết các trang và phân bổ sức mạnh link). */
export function InternalLinks({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  if (links.length === 0) return null;
  return (
    <section className="mt-10">
      <div className="sec-label">{title}</div>
      <ul className="pill-links">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="pill">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
