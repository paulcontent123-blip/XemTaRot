"use client";

import { useActionState } from "react";
import { submitPartnershipAction, type PartnerFormState, type PartnerKind } from "@/lib/actions/partnership";

export type PartnerField = {
  name: string;
  label: string;
  type?: "text" | "tel" | "email" | "select" | "textarea";
  placeholder?: string;
  options?: string[];
  required?: boolean;
  rows?: number;
};

/** Form của trang Hợp tác: mỗi hàng là một mảng 1–2 ô. Gửi bằng Server Action → lưu thành lead; thành công thì thay form bằng thông báo. */
export function PartnerForm({
  kind,
  rows,
  submitLabel,
  hidden,
  onDone,
}: {
  kind: PartnerKind;
  rows: PartnerField[][];
  submitLabel: string;
  /** Giá trị ẩn gửi kèm (vd. tên khóa học). */
  hidden?: Record<string, string>;
  onDone?: () => void;
}) {
  const [state, action, pending] = useActionState<PartnerFormState, FormData>(submitPartnershipAction.bind(null, kind), { status: "idle" });
  const err = state.fieldErrors ?? {};
  const val = state.values ?? {};

  if (state.status === "success") {
    return (
      <div className="text-center">
        <div style={{ fontSize: 40 }}>✅</div>
        <p className="mx-auto my-3 max-w-[420px] text-[13.5px] leading-[1.8] text-muted">{state.message}</p>
        {onDone && (
          <button type="button" className="btn-ghost" onClick={onDone}>
            Đóng
          </button>
        )}
      </div>
    );
  }

  return (
    <form action={action} noValidate>
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {rows.map((row, i) => (
        <div key={i} className={row.length > 1 ? "fg2" : undefined}>
          {row.map((f) => (
            <div key={f.name} className="fg">
              <label htmlFor={`${kind}-${f.name}`}>
                {f.label}
                {f.required ? " *" : ""}
              </label>
              {f.type === "select" ? (
                <select id={`${kind}-${f.name}`} name={f.name} defaultValue={val[f.name] ?? f.options?.[0]}>
                  {f.options?.map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
              ) : f.type === "textarea" ? (
                <textarea id={`${kind}-${f.name}`} name={f.name} rows={f.rows ?? 3} placeholder={f.placeholder} defaultValue={val[f.name]} aria-invalid={Boolean(err[f.name])} />
              ) : (
                <input
                  id={`${kind}-${f.name}`}
                  name={f.name}
                  type={f.type ?? "text"}
                  placeholder={f.placeholder}
                  defaultValue={val[f.name]}
                  autoComplete={f.type === "tel" ? "tel" : f.type === "email" ? "email" : "off"}
                  aria-invalid={Boolean(err[f.name])}
                />
              )}
              {err[f.name] && <span className="fg-err">{err[f.name]}</span>}
            </div>
          ))}
        </div>
      ))}
      {/* Honeypot chống bot */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {state.status === "error" && state.message && (
        <p role="alert" className="form-alert">
          ❌ {state.message}
        </p>
      )}
      <button className="submit-btn" disabled={pending}>
        {pending ? "Đang gửi…" : submitLabel}
      </button>
    </form>
  );
}
