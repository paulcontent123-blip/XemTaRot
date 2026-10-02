export type TocItem = { level: 2 | 3; id: string; text: string };

type Group = { item: TocItem; children: TocItem[] };

/** Danh sách mục lục: H2 đánh số 1, 2, 3…; H3 là gạch đầu dòng chấm tròn thụt vào dưới H2 gần nhất (H3 đứng trước mọi H2 thì hiện chấm tròn ở ngoài cùng). */
export function TocList({ items, links = true }: { items: TocItem[]; links?: boolean }) {
  const groups: Group[] = [];
  for (const item of items) {
    if (item.level === 2 || groups.length === 0) groups.push({ item, children: [] });
    else groups[groups.length - 1].children.push(item);
  }
  const label = (i: TocItem) => (links ? <a href={`#${i.id}`}>{i.text}</a> : <span>{i.text}</span>);

  return (
    <ol className="toc-list">
      {groups.map(({ item, children }) => (
        <li key={item.id} className={item.level === 3 ? "toc-orphan" : undefined}>
          {label(item)}
          {children.length > 0 && (
            <ul>
              {children.map((c) => (
                <li key={c.id}>{label(c)}</li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ol>
  );
}

/** Mục lục ở trang bài viết: thu gọn/mở bằng <details>, không cần JavaScript. */
export function PostToc({ items }: { items: TocItem[] }) {
  if (items.length === 0) return null;
  return (
    <details className="toc" open>
      <summary className="toc-title">📑 Mục lục</summary>
      <nav aria-label="Mục lục bài viết">
        <TocList items={items} />
      </nav>
    </details>
  );
}
