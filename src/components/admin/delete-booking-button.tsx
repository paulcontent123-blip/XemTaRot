"use client";

import { deleteBookingAction } from "@/lib/actions/booking-admin";

export function DeleteBookingButton({ id, label }: { id: string; label: string }) {
  return (
    <form
      action={deleteBookingAction}
      onSubmit={(e) => {
        if (!confirm(`Xóa lịch đặt của "${label}"? Khung giờ sẽ được mở lại. Thao tác này không hoàn tác được.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button className="act-btn act-del">Xóa</button>
    </form>
  );
}
