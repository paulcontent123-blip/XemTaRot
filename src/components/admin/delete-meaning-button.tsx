"use client";

import { deleteMeaningAction } from "@/lib/actions/meaning";

export function DeleteMeaningButton({ cardSlug, topic, orientation, label }: { cardSlug: string; topic: string; orientation: string; label: string }) {
  return (
    <form
      action={deleteMeaningAction}
      onSubmit={(e) => {
        if (!confirm(`Xóa lời giải "${label}"? Thao tác này không hoàn tác được.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="cardSlug" value={cardSlug} />
      <input type="hidden" name="topic" value={topic} />
      <input type="hidden" name="orientation" value={orientation} />
      <button className="act-btn act-del">Xóa</button>
    </form>
  );
}
