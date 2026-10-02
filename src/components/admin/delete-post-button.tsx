"use client";

import { deletePostAction } from "@/lib/actions/post-admin";

export function DeletePostButton({ id, label, text = "Xóa" }: { id: string; label: string; text?: string }) {
  return (
    <form
      action={deletePostAction}
      onSubmit={(e) => {
        if (!confirm(`Xóa bài "${label}"? Thao tác này không hoàn tác được.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button className="act-btn act-del">{text}</button>
    </form>
  );
}
