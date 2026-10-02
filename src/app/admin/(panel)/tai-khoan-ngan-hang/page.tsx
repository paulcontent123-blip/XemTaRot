import Link from "next/link";
import { DashTopbar } from "@/components/account-shell";
import { ConfirmSubmitButton } from "@/components/admin/confirm-submit-button";
import { requireAdmin } from "@/lib/auth";
import { activateAccountAction, deleteAccountAction, saveAccountAction } from "@/lib/actions/payment-admin";
import { MomoWallets } from "@/components/admin/momo-wallets";
import { Pager } from "@/components/pager";
import { pageHref, pageParam, paginate } from "@/lib/pagination";
import { listMomoWallets, listPaymentAccounts } from "@/lib/data/payments";
import { BANKS, vietQrUrl } from "@/lib/payment";

export const metadata = { title: "Tài khoản nhận tiền" };

const FLASH: Record<string, { text: string; err?: boolean }> = {
  added: { text: "Đã thêm tài khoản." },
  updated: { text: "Đã cập nhật tài khoản." },
  activated: { text: "Đã đổi tài khoản hiển thị ở trang thanh toán." },
  deleted: { text: "Đã xóa tài khoản." },
  momo_added: { text: "Đã thêm ví MoMo." },
  momo_updated: { text: "Đã cập nhật ví MoMo." },
  momo_activated: { text: "Đã đổi ví MoMo hiển thị ở trang thanh toán." },
  momo_deactivated: { text: "Đã tắt ví MoMo (khách không còn thấy MoMo nếu không có ví nào được bật)." },
  momo_deleted: { text: "Đã xóa ví MoMo." },
  momo_invalid: { text: "Thông tin ví MoMo không hợp lệ: số điện thoại 10 chữ số, tên chủ ví, link ảnh phải bắt đầu bằng https://.", err: true },
  invalid: { text: "Thông tin không hợp lệ: chọn ngân hàng, số tài khoản 6–20 chữ số, tên chủ tài khoản.", err: true },
  error: { text: "Thao tác không thành công, vui lòng thử lại.", err: true },
};

/** Tài khoản nhận tiền dùng để sinh mã VietQR ở cửa sổ thanh toán. Chỉ một tài khoản được bật tại một thời điểm. */
export default async function BankAccountsPage(props: PageProps<"/admin/tai-khoan-ngan-hang">) {
  await requireAdmin();
  const sp = await props.searchParams;
  const flash = FLASH[String(Array.isArray(sp.saved) ? sp.saved[0] : (sp.saved ?? ""))];
  const editId = String(Array.isArray(sp.sua) ? sp.sua[0] : (sp.sua ?? ""));
  const trang = pageParam(sp.trang);

  const isMomo = String(Array.isArray(sp.loai) ? sp.loai[0] : (sp.loai ?? "")) === "momo";
  const tabs = (
    <div className="mb-4 flex gap-2">
      <Link href="/admin/tai-khoan-ngan-hang" className={isMomo ? "btn-ghost" : "btn-main"} style={{ padding: "8px 18px", fontSize: 13 }}>
        🏦 Tài khoản ngân hàng
      </Link>
      <Link href="/admin/tai-khoan-ngan-hang?loai=momo" className={isMomo ? "btn-main" : "btn-ghost"} style={{ padding: "8px 18px", fontSize: 13 }}>
        🟣 Ví MoMo
      </Link>
    </div>
  );

  if (isMomo) {
    const wallets = await listMomoWallets();
    return (
      <>
        <DashTopbar title="🏦 Tài khoản nhận tiền" />
        {flash && (
          <p role="status" className={`dash-flash${flash.err ? " err" : ""}`}>
            {flash.text}
          </p>
        )}
        {tabs}
        <MomoWallets wallets={wallets} editId={editId} trang={trang} />
      </>
    );
  }

  const accounts = await listPaymentAccounts();
  const bankPage = paginate(accounts, trang, 10);
  const editing = accounts.find((a) => a.id === editId) ?? null;
  const active = accounts.find((a) => a.is_active) ?? null;

  return (
    <>
      <DashTopbar title="🏦 Tài khoản nhận tiền" />
      {flash && (
        <p role="status" className={`dash-flash${flash.err ? " err" : ""}`}>
          {flash.text}
        </p>
      )}

      {tabs}

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_300px]" style={{ maxWidth: 1000 }}>
        <div>
          <form action={saveAccountAction} className="form-box" style={{ margin: 0 }} key={editing?.id ?? "new"}>
            <div className="form-title">{editing ? "Sửa tài khoản" : "Thêm tài khoản"}</div>
            {editing && <input type="hidden" name="id" value={editing.id} />}
            <div className="fg">
              <label htmlFor="bank_code">Ngân hàng *</label>
              <select id="bank_code" name="bank_code" required defaultValue={editing?.bank_code ?? ""}>
                <option value="" disabled>
                  — Chọn ngân hàng —
                </option>
                {BANKS.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </div>
            <div className="fg">
              <label htmlFor="account_no">Số tài khoản *</label>
              <input id="account_no" name="account_no" inputMode="numeric" required maxLength={24} pattern="[0-9 ]{6,24}" defaultValue={editing?.account_no ?? ""} placeholder="1234567890" />
            </div>
            <div className="fg">
              <label htmlFor="account_name">Tên chủ tài khoản *</label>
              <input id="account_name" name="account_name" required maxLength={100} defaultValue={editing?.account_name ?? ""} placeholder="VEA MEDIA" style={{ textTransform: "uppercase" }} />
              <span className="text-[11px] text-muted">Viết hoa, không dấu — đúng như tên đăng ký ở ngân hàng.</span>
            </div>
            <div className="flex gap-2">
              <button className="btn-main" style={{ padding: "10px 24px", fontSize: 13 }}>
                {editing ? "Lưu thay đổi" : "Thêm tài khoản"}
              </button>
              {editing && (
                <Link href="/admin/tai-khoan-ngan-hang" className="btn-ghost" style={{ padding: "10px 20px", fontSize: 13 }}>
                  Hủy sửa
                </Link>
              )}
            </div>
            {accounts.length === 0 && <p className="mt-3 text-[12px] text-muted">Tài khoản đầu tiên sẽ tự động được bật để hiển thị ở trang thanh toán.</p>}
          </form>

          <div className="dt-wrap" style={{ marginTop: 20 }}>
            <table className="dt">
              <thead>
                <tr>
                  <th>Ngân hàng</th>
                  <th>Số tài khoản</th>
                  <th>Chủ tài khoản</th>
                  <th>Trạng thái</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {accounts.length === 0 && (
                  <tr>
                    <td colSpan={5} className="text-center text-muted" style={{ padding: 28 }}>
                      Chưa có tài khoản nào. Khách sẽ chưa thanh toán được cho tới khi bạn thêm và bật một tài khoản.
                    </td>
                  </tr>
                )}
                {bankPage.rows.map((a) => (
                  <tr key={a.id}>
                    <td className="text-[12.5px] font-semibold text-ink">
                      {a.bank_name}
                      <div className="text-[11.5px] font-normal text-muted">{a.bank_code}</div>
                    </td>
                    <td className="whitespace-nowrap font-mono text-[12.5px]">{a.account_no}</td>
                    <td className="text-[12.5px]">{a.account_name}</td>
                    <td>{a.is_active ? <span className="sp sp-done">Đang dùng</span> : <span className="sp sp-miss">Tắt</span>}</td>
                    <td>
                      <div className="flex items-center justify-end gap-2">
                        {!a.is_active && (
                          <form action={activateAccountAction}>
                            <input type="hidden" name="id" value={a.id} />
                            <button className="act-btn">Dùng tài khoản này</button>
                          </form>
                        )}
                        <Link href={`/admin/tai-khoan-ngan-hang?sua=${a.id}`} className="act-btn">
                          Sửa
                        </Link>
                        <form action={deleteAccountAction}>
                          <input type="hidden" name="id" value={a.id} />
                          <ConfirmSubmitButton className="act-btn act-del" message={`Xóa tài khoản ${a.bank_name} ${a.account_no}? Các đơn cũ vẫn được giữ.`}>
                            Xóa
                          </ConfirmSubmitButton>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={bankPage.page} pages={bankPage.pages} total={bankPage.total} unit="tài khoản" href={(p) => pageHref("/admin/tai-khoan-ngan-hang", { sua: editId }, "trang", p)} />
        </div>

        <div className="dcard">
          <div className="mb-3 text-[13px] font-bold text-ink">Xem trước mã QR</div>
          {active ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={vietQrUrl(active, 49000, "XTDEMO01")} alt="Mã VietQR mẫu" width={240} height={240} className="mx-auto rounded-[10px] border border-border bg-white p-1.5" />
              <p className="mt-3 text-[11.5px] leading-[1.7] text-muted">
                Mã mẫu (49.000đ, nội dung XTDEMO01) của tài khoản đang dùng: <strong className="text-ink">{active.bank_name}</strong> · {active.account_no}. Kiểm tra bằng app ngân hàng để chắc chắn đúng tài khoản.
              </p>
            </>
          ) : (
            <p className="text-[12.5px] text-muted">Thêm một tài khoản để xem mã QR.</p>
          )}
        </div>
      </div>
    </>
  );
}
