"use client";

/** Nút "Nâng cấp ngay" ở cột bên: báo cho khung chat (nơi đặt cửa sổ nâng cấp) mở cửa sổ. */
export const OPEN_UPGRADE_EVENT = "xt-open-upgrade";

export function UpgradeButton({ className, style, children }: { className?: string; style?: React.CSSProperties; children: React.ReactNode }) {
  return (
    <button type="button" className={className} style={style} onClick={() => window.dispatchEvent(new Event(OPEN_UPGRADE_EVENT))}>
      {children}
    </button>
  );
}
