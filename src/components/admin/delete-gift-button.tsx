"use client";

import { deleteGiftAction } from "@/lib/actions/gift-admin";

export function DeleteGiftButton({ id, label }: { id: string; label: string }) {
  return (
    <form
      action={deleteGiftAction}
      onSubmit={(e) => {
        if (!confirm(`Xóa quà tặng của "${label}"? Thao tác này không hoàn tác được.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button className="act-btn act-del">Xóa</button>
    </form>
  );
}
