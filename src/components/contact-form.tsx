"use client";

import { useActionState } from "react";
import { submitContactAction, type LeadState } from "@/lib/actions/lead";

const initial: LeadState = { status: "idle" };

export function ContactForm() {
  const [state, action, pending] = useActionState(submitContactAction, initial);
  const err = state.fieldErrors ?? {};
  const v = state.values ?? {};

  if (state.status === "success") {
    return (
      <div className="form-box">
        <div className="form-title">🔮 Gửi yêu cầu</div>
        <p className="form-ok">{state.message}</p>
      </div>
    );
  }

  return (
    <form action={action} className="form-box" noValidate>
      <div className="form-title">🔮 Gửi yêu cầu</div>
      <Field label="Họ tên *" name="name" error={err.name} defaultValue={v.name} autoComplete="name" placeholder="Nguyễn Thị A" />
      <div className="fg2">
        <Field label="Zalo / SĐT *" name="phone" type="tel" error={err.phone} defaultValue={v.phone} autoComplete="tel" placeholder="0912 xxx xxx" />
        <Field label="Email" name="email" type="email" error={err.email} defaultValue={v.email} autoComplete="email" placeholder="email@gmail.com" />
      </div>
      <div className="fg">
        <label htmlFor="message">Nội dung (tùy chọn)</label>
        <textarea id="message" name="message" rows={3} defaultValue={v.message} placeholder="Chia sẻ điều bạn cần hỗ trợ..." />
      </div>
      {/* Honeypot chống spam */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {state.status === "error" && <p className="form-alert">{state.message}</p>}
      <button disabled={pending} className="submit-btn">
        {pending ? "Đang gửi…" : "Gửi yêu cầu"}
      </button>
    </form>
  );
}

type FieldProps = {
  label: string;
  name: string;
  type?: string;
  error?: string;
  defaultValue?: string;
  autoComplete?: string;
  placeholder?: string;
};

function Field({ label, name, type = "text", error, defaultValue, autoComplete, placeholder }: FieldProps) {
  return (
    <div className="fg">
      <label htmlFor={name}>{label}</label>
      <input
        id={name}
        name={name}
        type={type}
        defaultValue={defaultValue}
        autoComplete={autoComplete}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
      />
      {error && <span className="fg-err">{error}</span>}
    </div>
  );
}
