"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { registerAction, resendRegisterOtpAction, verifyRegisterAction, type RegisterState, type VerifyState } from "@/lib/actions/register";

const RESEND_SECONDS = 60;

/** Đăng ký 2 bước: (1) thông tin tài khoản → gửi mã OTP qua email; (2) nhập mã 6 số để tạo tài khoản. */
export function RegisterForm() {
  const [state, action, pending] = useActionState<RegisterState, FormData>(registerAction, { status: "idle" });
  const err = state.fieldErrors ?? {};

  if (state.status === "otp" && state.email) return <OtpStep email={state.email} />;

  return (
    <form action={action} noValidate>
      <Field label="Họ tên" name="fullName" autoComplete="name" placeholder="Nguyễn Thị A" defaultValue={state.values?.fullName} error={err.fullName} />
      <Field label="Email" name="email" type="email" autoComplete="email" placeholder="email@gmail.com" defaultValue={state.values?.email} error={err.email} />
      <Field label="Mật khẩu (tối thiểu 8 ký tự)" name="password" type="password" autoComplete="new-password" placeholder="••••••••" error={err.password} />
      <Field label="Nhập lại mật khẩu" name="confirm" type="password" autoComplete="new-password" placeholder="••••••••" error={err.confirm} />
      {/* Honeypot chống bot */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />

      {state.status === "error" && state.message && (
        <p role="alert" className="form-alert">
          ❌ {state.message}
        </p>
      )}
      <button disabled={pending} className="submit-btn">
        {pending ? "Đang gửi mã xác thực…" : "Tiếp tục →"}
      </button>
      <div className="auth-note">
        Chúng tôi sẽ gửi mã xác thực 6 số tới email của bạn.
        <br />
        Đã có tài khoản? <Link href="/dang-nhap">Đăng nhập</Link>
      </div>
    </form>
  );
}

function OtpStep({ email }: { email: string }) {
  const [state, action, pending] = useActionState<VerifyState, FormData>(verifyRegisterAction, {});
  const [code, setCode] = useState("");
  const [cooldown, setCooldown] = useState(RESEND_SECONDS);
  const [note, setNote] = useState<{ text: string; err?: boolean } | null>(null);
  const [resending, startResend] = useTransition();
  const form = useRef<HTMLFormElement>(null);

  // Đếm ngược để bật lại nút "Gửi lại mã".
  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  function resend() {
    setNote(null);
    startResend(async () => {
      const res = await resendRegisterOtpAction(email);
      if (res.ok) {
        setCode("");
        setCooldown(RESEND_SECONDS);
        setNote({ text: "Đã gửi mã mới. Vui lòng kiểm tra email (cả mục Spam)." });
      } else {
        if (res.seconds) setCooldown(res.seconds);
        setNote({ text: res.error, err: true });
      }
    });
  }

  return (
    <form ref={form} action={action} noValidate>
      <p className="mb-4 text-center text-[13.5px] leading-[1.8] text-muted">
        Chúng tôi đã gửi mã xác thực 6 số tới <strong className="text-ink">{email}</strong>. Mã có hiệu lực trong 10 phút.
      </p>
      <input type="hidden" name="email" value={email} />
      <div className="fg">
        <label htmlFor="code">Mã xác thực</label>
        <input
          id="code"
          name="code"
          value={code}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "").slice(0, 6);
            setCode(v);
            // Đủ 6 số thì tự gửi.
            if (v.length === 6) setTimeout(() => form.current?.requestSubmit(), 0);
          }}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="000000"
          autoFocus
          aria-invalid={Boolean(state.error)}
          style={{ textAlign: "center", fontFamily: "ui-monospace, monospace", fontSize: 26, letterSpacing: "0.35em" }}
        />
      </div>

      {state.error && (
        <p role="alert" className="form-alert">
          ❌ {state.error}
        </p>
      )}
      {note && (
        <p role={note.err ? "alert" : "status"} className={note.err ? "form-alert" : "text-center text-[12.5px] text-muted"}>
          {note.err ? "❌ " : "✅ "}
          {note.text}
        </p>
      )}
      <button disabled={pending || code.length !== 6} className="submit-btn">
        {pending ? "Đang xác thực…" : "Xác nhận & tạo tài khoản"}
      </button>
      <div className="auth-note">
        Chưa nhận được mã?{" "}
        <button type="button" onClick={resend} disabled={cooldown > 0 || resending} className="text-ora underline disabled:cursor-not-allowed disabled:opacity-50 disabled:no-underline">
          {resending ? "Đang gửi…" : cooldown > 0 ? `Gửi lại mã (${cooldown}s)` : "Gửi lại mã"}
        </button>
        <br />
        Nhập nhầm email?{" "}
        <button type="button" onClick={() => window.location.reload()} className="text-ora underline">
          Đăng ký lại
        </button>
      </div>
    </form>
  );
}

type FieldProps = {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  placeholder?: string;
  defaultValue?: string;
  error?: string;
};

function Field({ label, name, type = "text", autoComplete, placeholder, defaultValue, error }: FieldProps) {
  return (
    <div className="fg">
      <label htmlFor={name}>{label}</label>
      <input
        id={name}
        name={name}
        type={type}
        required
        autoComplete={autoComplete}
        placeholder={placeholder}
        defaultValue={defaultValue}
        aria-invalid={Boolean(error)}
      />
      {error && <span className="fg-err">{error}</span>}
    </div>
  );
}
