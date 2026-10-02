"use client";

import { deleteCategoryAction } from "@/lib/actions/post-admin";

export function DeleteCategoryButton({ slug, label }: { slug: string; label: string }) {
  return (
    <form
      action={deleteCategoryAction}
      onSubmit={(e) => {
        if (!confirm(`Xóa danh mục "${label}"? Các bài thuộc danh mục này sẽ không còn danh mục.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="slug" value={slug} />
      <button className="act-btn act-del">Xóa danh mục</button>
    </form>
  );
}
