"use client";

import { deleteReaderAction } from "@/lib/actions/reader-admin";

export function DeleteReaderButton({ slug, label }: { slug: string; label: string }) {
  return (
    <form
      action={deleteReaderAction}
      onSubmit={(e) => {
        if (!confirm(`Xóa Reader "${label}"? Thao tác này không hoàn tác được.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="slug" value={slug} />
      <button className="act-btn act-del">Xóa</button>
    </form>
  );
}
