import Link from "next/link";
import { DashTopbar } from "@/components/account-shell";
import { Pager } from "@/components/pager";
import { requireUser } from "@/lib/auth";
import { getMyGifts, type MyGift } from "@/lib/data/gifts";
import { formatDate, formatVnd } from "@/lib/format";
import { pageHref, pageParam, paginate } from "@/lib/pagination";

export const metadata = { title: "Quà đã tặng" };

type Label = { text: string; cls: string };

/** Trạng thái người tặng nhìn thấy (gộp "Đã hết hạn" từ hạn dùng). */
function label(g: MyGift, now: number): Label {
  if (g.status === "cancelled") return { text: "Đã hủy", cls: "sp-miss" };
  if (g.status === "pending") return { text: g.payment_code ? "Chờ thanh toán" : "Chờ xác nhận", cls: "sp-wait" };
  if (g.status === "redeemed") return { text: "Đã dùng hết", cls: "sp-done" };
  if (g.expires_at && new Date(g.expires_at).getTime() < now) return { text: "Đã hết hạn", cls: "sp-miss" };
  return { text: g.status === "sent" ? "Đã gửi thiệp" : "Đã có mã · chờ gửi thiệp", cls: "sp-new" };
}

/** Quà đã tặng của người dùng: trạng thái, mã voucher, số buổi còn lại, hạn dùng, link thiệp. */
export default async function MyGiftsPage(props: PageProps<"/tai-khoan/qua-tang">) {
  await requireUser();
  const sp = await props.searchParams;
  const allGifts = await getMyGifts();
  const giftPage = paginate(allGifts, pageParam(sp.trang), 10);
  const gifts = giftPage.rows;
  const now = new Date().getTime();

  return (
    <>
      <DashTopbar title="🎁 Quà đã tặng">
        <Link href="/qua-tang" className="btn-main" style={{ padding: "9px 18px", fontSize: 13 }}>
          + Tặng quà mới
        </Link>
      </DashTopbar>
      <div className="dt-wrap">
        <table className="dt">
          <thead>
            <tr>
              <th>Gói quà</th>
              <th>Người nhận</th>
              <th>Trạng thái</th>
              <th>Voucher</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {allGifts.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center text-muted" style={{ padding: 28 }}>
                  Bạn chưa tặng quà nào. Quà tặng khi đã đăng nhập sẽ được lưu tại đây.
                </td>
              </tr>
            )}
            {gifts.map((g) => {
              const st = label(g, now);
              return (
                <tr key={g.id}>
                  <td className="text-[12.5px]">
                    <div className="font-semibold text-ink">{g.package_name}</div>
                    <div className="text-[11.5px] text-muted">
                      {formatVnd(g.amount)} · {formatDate(g.created_at)}
                    </div>
                  </td>
                  <td className="text-[12.5px]">
                    <div>{g.recipient_name || "—"}</div>
                    <div className="text-muted">{g.recipient_contact}</div>
                  </td>
                  <td>
                    <span className={`sp ${st.cls}`}>{st.text}</span>
                  </td>
                  <td className="text-[12.5px]">
                    {g.voucher_code ? (
                      <>
                        <div className="font-mono font-semibold text-ora">{g.voucher_code}</div>
                        <div className="text-[11.5px] text-muted">
                          Còn {Math.max(0, (g.sessions_total ?? 0) - g.sessions_used)}/{g.sessions_total ?? 0} buổi
                          {g.expires_at ? ` · hạn ${formatDate(g.expires_at)}` : ""}
                        </div>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    <div className="flex flex-col items-end gap-1.5">
                      {g.status === "pending" && g.payment_code && (
                        <Link href={`/thanh-toan/${g.payment_code}`} className="act-btn">
                          Xem thanh toán
                        </Link>
                      )}
                      {g.voucher_code && (
                        <Link href={`/thiep/${g.voucher_code}`} className="act-btn">
                          Xem thiệp
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pager page={giftPage.page} pages={giftPage.pages} total={giftPage.total} unit="quà tặng" href={(p) => pageHref("/tai-khoan/qua-tang", {}, "trang", p)} />
      <p className="mt-4 text-[12.5px] text-muted">
        Sau khi thanh toán được xác nhận, mã voucher được tạo và ban quản trị sẽ gửi thiệp cho người nhận qua Zalo hoặc email. Bạn cũng có thể tự chuyển link thiệp cho họ.
      </p>
    </>
  );
}
