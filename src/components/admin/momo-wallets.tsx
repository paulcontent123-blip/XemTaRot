import Link from "next/link";
import { ConfirmSubmitButton } from "@/components/admin/confirm-submit-button";
import { ImageUploadField } from "@/components/admin/image-upload-field";
import { activateMomoWalletAction, deactivateMomoWalletAction, deleteMomoWalletAction, saveMomoWalletAction } from "@/lib/actions/payment-admin";
import { Pager } from "@/components/pager";
import type { MomoWalletRow } from "@/lib/data/payments";
import { pageHref, paginate } from "@/lib/pagination";

/** Quản lý ví MoMo nhận tiền: thêm / sửa ví (số điện thoại, tên chủ ví, ảnh QR), bật một ví để khách thanh toán. */
export function MomoWallets({ wallets, editId, trang = 1 }: { wallets: MomoWalletRow[]; editId: string; trang?: number }) {
  const editing = wallets.find((w) => w.id === editId) ?? null;
  const active = wallets.find((w) => w.is_active) ?? null;
  const walletPage = paginate(wallets, trang, 10);

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_300px]" style={{ maxWidth: 1000 }}>
      <div>
        <form action={saveMomoWalletAction} className="form-box" style={{ margin: 0 }} key={editing?.id ?? "new"}>
          <div className="form-title">{editing ? "Sửa ví MoMo" : "🟣 Thêm ví MoMo"}</div>
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="fg">
              <label htmlFor="phone">Số điện thoại MoMo *</label>
              <input id="phone" name="phone" inputMode="tel" required maxLength={16} defaultValue={editing?.phone ?? ""} placeholder="0912345678" />
            </div>
            <div className="fg">
              <label htmlFor="owner_name">Tên chủ ví *</label>
              <input id="owner_name" name="owner_name" required maxLength={100} defaultValue={editing?.owner_name ?? ""} placeholder="NGUYEN VAN A" style={{ textTransform: "uppercase" }} />
            </div>
          </div>
          <ImageUploadField name="qr_url" label="Ảnh mã QR nhận tiền" initialUrl={editing?.qr_url ?? ""} hint="Trong app MoMo: Nhận tiền → Mã QR nhận tiền → Lưu ảnh, rồi tải ảnh đó lên đây." />
          <div className="fg">
            <label htmlFor="qr_link">…hoặc dán link ảnh https://</label>
            <input id="qr_link" name="qr_link" type="url" maxLength={500} placeholder="https://" />
            <span className="text-[11px] text-muted">Chỉ dùng khi không tải ảnh lên. Nếu đã tải ảnh thì ảnh tải lên được ưu tiên.</span>
          </div>
          <div className="fg">
            <label htmlFor="note">Ghi chú nội bộ (tùy chọn)</label>
            <input id="note" name="note" maxLength={200} defaultValue={editing?.note ?? ""} placeholder="Ví của ai, dùng cho việc gì…" />
          </div>
          <label className="mb-3 flex items-center gap-2 text-[13px] text-ink">
            <input type="checkbox" name="is_active" defaultChecked={editing?.is_active ?? true} /> Dùng ví MoMo này để nhận tiền (tắt ví MoMo đang dùng khác)
          </label>
          <div className="flex gap-2">
            <button className="btn-main" style={{ padding: "10px 24px", fontSize: 13 }}>
              {editing ? "Lưu thay đổi" : "Thêm ví MoMo"}
            </button>
            {editing && (
              <Link href="/admin/tai-khoan-ngan-hang?loai=momo" className="btn-ghost" style={{ padding: "10px 20px", fontSize: 13 }}>
                Hủy sửa
              </Link>
            )}
          </div>
        </form>

        <div className="dt-wrap" style={{ marginTop: 20 }}>
          <table className="dt">
            <thead>
              <tr>
                <th>Ví MoMo</th>
                <th>Ảnh QR</th>
                <th>Trạng thái</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {wallets.length === 0 && (
                <tr>
                  <td colSpan={4} className="text-center text-muted" style={{ padding: 28 }}>
                    Chưa có ví MoMo nào. Khách sẽ chưa thấy lựa chọn MoMo cho tới khi bạn thêm và bật một ví.
                  </td>
                </tr>
              )}
              {walletPage.rows.map((w) => (
                <tr key={w.id}>
                  <td className="text-[12.5px] font-semibold text-ink">
                    <span className="font-mono">{w.phone}</span>
                    <div className="text-[11.5px] font-normal text-muted">{w.owner_name}</div>
                    {w.note && <div className="text-[11.5px] font-normal text-faint">{w.note}</div>}
                  </td>
                  <td className="text-[12px]">
                    {w.qr_url ? (
                      <a href={w.qr_url} target="_blank" rel="noreferrer" className="underline">
                        Xem ảnh
                      </a>
                    ) : (
                      <span className="text-muted">Chưa có</span>
                    )}
                  </td>
                  <td>{w.is_active ? <span className="sp sp-done">Đang dùng</span> : <span className="sp sp-miss">Tắt</span>}</td>
                  <td>
                    <div className="flex items-center justify-end gap-2">
                      <form action={w.is_active ? deactivateMomoWalletAction : activateMomoWalletAction}>
                        <input type="hidden" name="id" value={w.id} />
                        <button className="act-btn">{w.is_active ? "Tắt" : "Dùng ví này"}</button>
                      </form>
                      <Link href={`/admin/tai-khoan-ngan-hang?loai=momo&sua=${w.id}`} className="act-btn">
                        Sửa
                      </Link>
                      <form action={deleteMomoWalletAction}>
                        <input type="hidden" name="id" value={w.id} />
                        <ConfirmSubmitButton className="act-btn act-del" message={`Xóa ví MoMo ${w.phone}? Các đơn cũ vẫn được giữ.`}>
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
        <Pager page={walletPage.page} pages={walletPage.pages} total={walletPage.total} unit="ví" href={(p) => pageHref("/admin/tai-khoan-ngan-hang", { loai: "momo", sua: editId }, "trang", p)} />
      </div>

      <div className="dcard">
        <div className="mb-3 text-[13px] font-bold text-ink">Khách sẽ thấy</div>
        {active ? (
          <>
            {active.qr_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={active.qr_url} alt="Mã QR ví MoMo" width={240} height={240} className="mx-auto rounded-[10px] border border-border bg-white p-1.5" style={{ objectFit: "contain" }} />
            ) : (
              <p className="text-[12.5px] text-muted">Ví chưa có ảnh QR — khách chỉ thấy số điện thoại để chuyển tiền thủ công.</p>
            )}
            <p className="mt-3 text-[11.5px] leading-[1.7] text-muted">
              Ví đang dùng: <strong className="text-ink">{active.phone}</strong> · {active.owner_name}. Khách chuyển tiền, ghi mã đơn vào lời nhắn rồi bấm «Tôi đã thanh toán»; bạn đối soát trong mục Thanh toán.
            </p>
          </>
        ) : (
          <p className="text-[12.5px] text-muted">Chưa có ví nào được bật nên khách chưa thấy MoMo.</p>
        )}
      </div>
    </div>
  );
}
