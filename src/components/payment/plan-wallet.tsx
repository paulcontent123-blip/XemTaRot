"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { activatePlanAction } from "@/lib/actions/payment";

type Stored = { id: string; name: string; days: number };

/** Kho gói đã mua nhưng chưa dùng: mỗi gói có nút «Dùng gói này»; gói đang chạy được tạm dừng và giữ lại phần còn lại. */
export function PlanWallet({ stored, activeName, activeDaysLeft }: { stored: Stored[]; activeName: string | null; activeDaysLeft: number | null }) {
  const router = useRouter();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();

  function activate(id: string) {
    setErr("");
    start(async () => {
      const res = await activatePlanAction(id);
      if (res.ok) {
        setConfirmId(null);
        router.refresh();
      } else setErr(res.error);
    });
  }

  return (
    <div className="mb-6" style={{ maxWidth: 900 }}>
      <h2 className="mb-1 text-[15px] font-bold text-ink">🎒 Gói đã mua, chưa dùng ({stored.length})</h2>
      <p className="mb-3 text-[12.5px] text-muted">Bạn đã mua gói mới khi vẫn còn gói đang chạy nên gói mới được cất vào đây, chưa mất ngày nào. Chọn lúc nào bạn muốn dùng.</p>
      {err && (
        <p role="alert" className="mb-2 text-[13px] text-rose">
          {err}
        </p>
      )}
      <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
        {stored.map((s) => (
          <div key={s.id} className="dcard">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[13px] font-bold text-ink">{s.name}</div>
              <span className="sp sp-new">Trong kho</span>
            </div>
            <div className="my-2 text-[12.5px] text-muted">Dùng được {s.days} ngày kể từ lúc bạn chọn dùng.</div>
            {confirmId === s.id ? (
              <div>
                <p className="mb-2 text-[12px] leading-[1.6] text-ink2">
                  {activeName
                    ? `Gói ${activeName} hiện tại sẽ được tạm dừng và giữ lại ${activeDaysLeft ?? 0} ngày còn lại trong kho. Bạn có thể quay lại dùng bất cứ lúc nào.`
                    : "Gói bắt đầu tính thời gian ngay khi bạn xác nhận."}
                </p>
                <div className="flex gap-2">
                  <button type="button" className="btn-main" style={{ padding: "7px 16px", fontSize: 12.5 }} onClick={() => activate(s.id)} disabled={pending}>
                    {pending ? "Đang đổi…" : "Xác nhận dùng"}
                  </button>
                  <button type="button" className="btn-ghost" style={{ padding: "7px 16px", fontSize: 12.5 }} onClick={() => setConfirmId(null)} disabled={pending}>
                    Hủy
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" className="btn-main" style={{ padding: "8px 18px", fontSize: 12.5 }} onClick={() => setConfirmId(s.id)}>
                Dùng gói này
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
