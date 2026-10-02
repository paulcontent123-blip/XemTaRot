"use client";

import Link from "next/link";
import { useEffect } from "react";
import { PaymentModal } from "@/components/payment/payment-modal";

const money = (n: number) => n.toLocaleString("vi-VN");

export type UpgradePlan = { slug: string; name: string; price: number; originalPrice: number | null; perks: string[] };

/**
 * Cửa sổ nâng cấp AI Premium (thiết kế gốc #modal-ai-upgrade). Đã đăng nhập → mở cửa sổ thanh toán VietQR;
 * khách chưa đăng nhập → mời đăng nhập trước (gói gắn với tài khoản).
 */
export function UpgradeModal({ open, onClose, plan, account }: { open: boolean; onClose: () => void; plan: UpgradePlan; account: string | null }) {
  useEffect(() => {
    if (!open || account) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, account, onClose]);

  if (account) {
    return (
      <PaymentModal
        open={open}
        onClose={onClose}
        item={{
          kind: "plan",
          ref: plan.slug,
          title: `Đăng ký gói ${plan.name}`,
          subtitle: (
            <>
              {money(plan.price)}đ cho một tháng sử dụng, tài khoản <strong className="text-ink">{account}</strong>.
            </>
          ),
          summary: `Gói ${plan.name} · theo tháng`,
          amount: plan.price,
        }}
        loginNext="/tai-khoan/goi"
      />
    );
  }

  return (
    <div className={`modal-overlay${open ? " on" : ""}`} onClick={onClose} role="presentation">
      <div className="modal" role="dialog" aria-modal="true" aria-label="Nâng cấp AI Tarot" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="modal-close" onClick={onClose} aria-label="Đóng">
          ×
        </button>
        <div className="modal-title">🤖 Nâng cấp AI Tarot</div>
        <div className="modal-sub">{plan.perks.join(" · ")}</div>
        <div className="modal-price">
          <div className="modal-price-v">
            {money(plan.price)}đ<span>/tháng</span>
          </div>
          {plan.originalPrice ? <div className="modal-price-o">Giá gốc {money(plan.originalPrice)}đ</div> : null}
        </div>
        <p className="mb-4 text-center text-[13.5px] leading-[1.8] text-muted">Gói được gắn với tài khoản của bạn. Vui lòng đăng nhập (hoặc tạo tài khoản miễn phí) để đăng ký.</p>
        <div className="flex justify-center gap-3">
          <Link href="/dang-nhap?next=%2Ftai-khoan%2Fgoi" className="btn-main">
            Đăng nhập
          </Link>
          <Link href="/dang-ky" className="btn-ghost">
            Tạo tài khoản
          </Link>
        </div>
      </div>
    </div>
  );
}
