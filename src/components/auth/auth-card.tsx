/** Khung màn hình đăng nhập/đăng ký theo thiết kế gốc (nền tím đen, hộp kính mờ). */
export function AuthCard({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="auth-screen">
      <div className="auth-box">
        <div className="auth-logo">
          <div className="auth-logo-ico">🔮</div>
          <h1 className="auth-logo-text">{title}</h1>
          <p className="auth-logo-sub">{subtitle}</p>
        </div>
        {children}
      </div>
    </div>
  );
}
