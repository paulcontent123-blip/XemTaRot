"use client";

import { useState, useTransition } from "react";
import { PaymentModal } from "@/components/payment/payment-modal";
import { createGiftAction } from "@/lib/actions/gift";
import type { GiftPackage } from "@/lib/data/home";

const money = (n: number) => n.toLocaleString("vi-VN");

/** Chọn gói quà → điền thông tin người tặng / người nhận → gửi yêu cầu. Admin xác nhận thanh toán rồi gửi thiệp + mã. */
export function GiftFlow({ packages, initial }: { packages: GiftPackage[]; initial: string }) {
  const [slug, setSlug] = useState(packages.some((p) => p.slug === initial) ? initial : (packages.find((p) => p.ribbon === "PHỔ BIẾN") ?? packages[0]).slug);
  const [form, setForm] = useState({ senderName: "", senderPhone: "", recipientName: "", recipientZalo: "", recipientEmail: "", message: "" });
  const [err, setErr] = useState<{ message?: string; fields?: Record<string, string> }>({});
  const [done, setDone] = useState<{ id: string; name: string; amount: number } | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [pending, start] = useTransition();
  const pkg = packages.find((p) => p.slug === slug)!;
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr({});
    start(async () => {
      const res = await createGiftAction({ package: slug, ...form });
      if (res.ok) {
        setDone({ id: res.id, name: pkg.name, amount: pkg.price });
        setPayOpen(true);
        setForm({ senderName: "", senderPhone: "", recipientName: "", recipientZalo: "", recipientEmail: "", message: "" });
      } else setErr({ message: res.error, fields: res.fieldErrors });
    });
  }

  return (
    <>
      <div className="gift-grid">
        {packages.map((g) => (
          <div key={g.id} className="gift-card" data-ribbon={g.ribbon ?? undefined} style={g.slug === slug ? { borderColor: "var(--ora)", boxShadow: "0 0 0 2px var(--ora-g)" } : undefined}>
            <div className="gf-ico">{g.icon}</div>
            <div className="gf-name">{g.name}</div>
            <div className="gf-desc">{g.description}</div>
            <div className="gf-price">{g.priceLabel}</div>
            <button type="button" className="gf-btn" aria-pressed={g.slug === slug} onClick={() => setSlug(g.slug)}>
              {g.slug === slug ? "✓ Đã chọn gói này" : "🎁 Chọn gói này"}
            </button>
          </div>
        ))}
      </div>

      <div id="gui-qua" className="form-box" style={{ maxWidth: 760, margin: "28px auto 0" }}>
        {done ? (
          <div className="text-center">
            <div style={{ fontSize: 40 }}>🎁</div>
            <h2 className="form-title" style={{ border: 0, marginBottom: 6 }}>
              Đã nhận yêu cầu tặng quà!
            </h2>
            <p className="mx-auto mb-4 max-w-[520px] text-[13.5px] leading-[1.8] text-muted">
              Đã nhận yêu cầu {done.name}. Hãy hoàn tất thanh toán để chúng tôi xác nhận; sau khi đối soát, thiệp điện tử kèm mã kích hoạt sẽ được gửi tới người nhận.
            </p>
            <button type="button" className="btn-main mb-3" onClick={() => setPayOpen(true)}>
              💳 Thanh toán ngay · {money(done.amount)}đ
            </button>
            <br />
            <button type="button" className="btn-ghost" onClick={() => setDone(null)}>
              Gửi thêm một món quà khác
            </button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
            <div className="form-title">
              {pkg.icon} Tặng {pkg.name} · {money(pkg.price)}đ
            </div>
            {err.message && (
              <p role="alert" className="mb-3 text-[13px] text-rose">
                {err.message}
              </p>
            )}
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted">Người tặng</div>
            <div className="fg2">
              <div className="fg">
                <label htmlFor="g-sn">Họ tên *</label>
                <input id="g-sn" value={form.senderName} onChange={set("senderName")} autoComplete="name" aria-invalid={!!err.fields?.senderName} />
                {err.fields?.senderName && <span className="fg-err">{err.fields.senderName}</span>}
              </div>
              <div className="fg">
                <label htmlFor="g-sp">Zalo / SĐT *</label>
                <input id="g-sp" type="tel" value={form.senderPhone} onChange={set("senderPhone")} autoComplete="tel" placeholder="0912 xxx xxx" aria-invalid={!!err.fields?.senderPhone} />
                {err.fields?.senderPhone && <span className="fg-err">{err.fields.senderPhone}</span>}
              </div>
            </div>
            <div className="mb-2 mt-2 text-[11px] font-semibold uppercase tracking-wide text-muted">Người nhận</div>
            <div className="fg">
              <label htmlFor="g-rn">Tên người nhận</label>
              <input id="g-rn" value={form.recipientName} onChange={set("recipientName")} />
            </div>
            <div className="fg2">
              <div className="fg">
                <label htmlFor="g-rz">Zalo người nhận</label>
                <input id="g-rz" type="tel" value={form.recipientZalo} onChange={set("recipientZalo")} placeholder="0912 xxx xxx" aria-invalid={!!err.fields?.recipientZalo} />
                {err.fields?.recipientZalo && <span className="fg-err">{err.fields.recipientZalo}</span>}
              </div>
              <div className="fg">
                <label htmlFor="g-re">Hoặc email người nhận</label>
                <input id="g-re" type="email" value={form.recipientEmail} onChange={set("recipientEmail")} aria-invalid={!!err.fields?.recipientEmail} />
                {err.fields?.recipientEmail && <span className="fg-err">{err.fields.recipientEmail}</span>}
              </div>
            </div>
            <div className="fg">
              <label htmlFor="g-m">Lời nhắn trên thiệp (tùy chọn)</label>
              <textarea id="g-m" rows={3} maxLength={500} value={form.message} onChange={set("message")} placeholder="Chúc bạn một năm thật bình an…" />
              {err.fields?.message && <span className="fg-err">{err.fields.message}</span>}
            </div>
            <button className="submit-btn" disabled={pending}>
              {pending ? "Đang gửi…" : `Gửi yêu cầu tặng quà · ${money(pkg.price)}đ`}
            </button>
          </form>
        )}
      </div>

      {done && (
        <PaymentModal
          open={payOpen}
          onClose={() => setPayOpen(false)}
          item={{
            kind: "gift",
            ref: done.id,
            title: `Thanh toán ${done.name}`,
            subtitle: <>{money(done.amount)}đ cho E-Voucher tặng người thân.</>,
            summary: done.name,
            amount: done.amount,
            confirmLabel: "Xác nhận thanh toán",
          }}
        />
      )}
    </>
  );
}
