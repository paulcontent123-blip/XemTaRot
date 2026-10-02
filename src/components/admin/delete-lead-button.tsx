"use client";

import { deleteLeadAction } from "@/lib/actions/lead-admin";

export function DeleteLeadButton({ id, label, className = "act-btn act-del" }: { id: string; label: string; className?: string }) {
  return (
    <form
      action={deleteLeadAction}
      onSubmit={(e) => {
        if (!confirm(`Xóa lead "${label}"? Thao tác này không hoàn tác được.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button className={className}>Xóa</button>
    </form>
  );
}
