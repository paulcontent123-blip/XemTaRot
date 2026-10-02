"use client";

import Link from "next/link";
import { useActionState, useEffect, useState, useTransition } from "react";
import { confirmPasswordResetAction, requestPasswordResetAction, type ResetState } from "@/lib/actions/password-reset";

const RESEND_SECONDS = 60;

/** Quên mật khẩu 2 bước: (1) nhập email → nhận mã 6 số; (2) nhập mã + mật khẩu mới. */
export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [error, setError] = useState("");
  const [sending, startSend] = useTransition();

  function send(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    startSend(async () => {
      const res = await requestPasswordResetAction(email);
      if (res.ok) setStep("code");
      else setError(res.error);
    });
  }

  if (step === "code") return <ResetStep email={email.trim().toLowerCase()} onBack={() => setStep("email")} />;

  return (
    <form onSubmit={send} noValidate>
      <p className="mb-4 text-center text-[13.5px] leading-[1.8] text-muted">Nhập email đã đăng ký, chúng tôi sẽ gửi mã xác thực 6 số để bạn đặt mật khẩu mới.</p>
      <div className="fg">
        <label htmlFor="fp-email">Email</label>
        <input id="fp-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@gmail.com" autoFocus />
      </div>
      {error && (
        <p role="alert" className="form-alert">
          ❌ {error}
        </p>
      )}
      <button disabled={sending || !email.trim()} className="submit-btn">
        {sending ? "Đang gửi mã…" : "Gửi mã xác thực →"}
      </button>
      <div className="auth-note">
        Nhớ mật khẩu rồi? <Link href="/dang-nhap">Đăng nhập</Link>
      </div>
    </form>
  );
}

function ResetStep({ email, onBack }: { email: string; onBack: () => void }) {
  const [state, action, pending] = useActionState<ResetState, FormData>(confirmPasswordResetAction, {});
  const [cooldown, setCooldown] = useState(RESEND_SECONDS);
  const [note, setNote] = useState<{ text: string; err?: boolean } | null>(null);
  const [resending, startResend] = useTransition();
  const err = state.fieldErrors ?? {};

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  function resend() {
    setNote(null);
    startResend(async () => {
      const res = await requestPasswordResetAction(email);
      if (res.ok) {
        setCooldown(RESEND_SECONDS);
        setNote({ text: "Đã gửi lại mã. Vui lòng kiểm tra email (cả mục Spam)." });
      } else setNote({ text: res.error, err: true });
    });
  }

  return (
    <form action={action} noValidate>
      <p className="mb-4 text-center text-[13.5px] leading-[1.8] text-muted">
        Nếu <strong className="text-ink">{email}</strong> đã đăng ký, chúng tôi vừa gửi mã xác thực 6 số tới email này. Mã có hiệu lực trong 10 phút.
      </p>
      <input type="hidden" name="email" value={email} />
      <div className="fg">
        <label htmlFor="fp-code">Mã xác thực</label>
        <input
          id="fp-code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="000000"
          autoFocus
          aria-invalid={Boolean(err.code)}
          style={{ textAlign: "center", fontFamily: "ui-monospace, monospace", fontSize: 26, letterSpacing: "0.35em" }}
        />
        {err.code && <span className="fg-err">{err.code}</span>}
      </div>
      <div className="fg">
        <label htmlFor="fp-pw">Mật khẩu mới (tối thiểu 8 ký tự)</label>
        <input id="fp-pw" name="password" type="password" autoComplete="new-password" placeholder="••••••••" aria-invalid={Boolean(err.password)} />
        {err.password && <span className="fg-err">{err.password}</span>}
      </div>
      <div className="fg">
        <label htmlFor="fp-confirm">Nhập lại mật khẩu mới</label>
        <input id="fp-confirm" name="confirm" type="password" autoComplete="new-password" placeholder="••••••••" aria-invalid={Boolean(err.confirm)} />
        {err.confirm && <span className="fg-err">{err.confirm}</span>}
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
      <button disabled={pending} className="submit-btn">
        {pending ? "Đang đặt lại…" : "Đặt lại mật khẩu"}
      </button>
      <div className="auth-note">
        Chưa nhận được mã?{" "}
        <button type="button" onClick={resend} disabled={cooldown > 0 || resending} className="text-ora underline disabled:cursor-not-allowed disabled:opacity-50 disabled:no-underline">
          {resending ? "Đang gửi…" : cooldown > 0 ? `Gửi lại mã (${cooldown}s)` : "Gửi lại mã"}
        </button>
        <br />
        Nhập nhầm email?{" "}
        <button type="button" onClick={onBack} className="text-ora underline">
          Nhập lại
        </button>
      </div>
    </form>
  );
}
