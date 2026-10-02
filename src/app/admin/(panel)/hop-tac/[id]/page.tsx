import Link from "next/link";
import { notFound } from "next/navigation";
import { DashTopbar } from "@/components/account-shell";
import { ConfirmSubmitButton } from "@/components/admin/confirm-submit-button";
import { requireAdmin } from "@/lib/auth";
import { deletePartnerAction, updatePartnerAction } from "@/lib/actions/partner-admin";
import { getLead } from "@/lib/data/admin-leads";
import { isPartnerType, PARTNER_STATUS, PARTNER_STATUS_FLOW, PARTNER_TYPES, type PartnerType } from "@/lib/data/admin-partner";

export const metadata = { title: "Chi tiết đơn hợp tác" };

const fmt = (iso: string) => new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Gợi ý bước tiếp theo theo loại đơn + trạng thái. */
const HINT: Record<PartnerType, string> = {
  reader: "Quy trình: hẹn «Phỏng vấn năng lượng» qua Zalo → chọn «Đạt» → bấm «Tạo hồ sơ Reader» (điền sẵn thông tin, Reader mới có link affiliate riêng).",
  b2b: "Quy trình: báo giá qua Zalo trong 2 giờ làm việc → «Đã báo giá» → «Đã chốt» hoặc «Không chốt».",
  banner: "Quy trình: gửi bảng giá và vị trí banner còn trống qua Zalo → «Đã báo giá» → «Đã chốt» hoặc «Không chốt».",
  affiliate: "Quy trình: xem kênh của cộng tác viên → «Đã duyệt» và gửi link affiliate riêng qua Zalo (hoặc «Từ chối»).",
  academy: "Quy trình: liên hệ Zalo hướng dẫn học phí và tham gia → «Đã liên hệ» → «Đã ghi danh» (hoặc «Đã hủy»).",
};

export default async function PartnerRequestDetailPage(props: PageProps<"/admin/hop-tac/[id]">) {
  await requireAdmin();
  const { id } = await props.params;
  const sp = await props.searchParams;
  const lead = await getLead(id);
  if (!lead || !isPartnerType(lead.type)) notFound();

  const type = lead.type as PartnerType;
  const p = lead.payload as Record<string, unknown>;
  const name = String(p.name ?? "(không tên)");
  const phone = String(p.phone ?? "").replace(/[^\d+]/g, "");
  const message = typeof p.message === "string" ? p.message : "";
  const extra = Object.entries(p).filter(([k]) => !["name", "phone", "message"].includes(k));
  const status = lead.status as string;
  const options = PARTNER_STATUS_FLOW[type].includes(status) ? PARTNER_STATUS_FLOW[type] : [status, ...PARTNER_STATUS_FLOW[type]];
  const st = PARTNER_STATUS[status] ?? { label: status, cls: "sp-wait" };
  const saved = String(Array.isArray(sp.saved) ? sp.saved[0] : (sp.saved ?? ""));

  return (
    <>
      <DashTopbar title={`${PARTNER_TYPES[type].icon} ${name}`}>
        <Link href={`/admin/hop-tac?loai=${type}`} className="btn-ghost" style={{ padding: "7px 16px", fontSize: 13 }}>
          ← Danh sách
        </Link>
      </DashTopbar>

      {saved === "1" && (
        <p role="status" className="dash-flash">
          Đã lưu thay đổi.
        </p>
      )}
      {saved === "error" && (
        <p role="alert" className="dash-flash err">
          Lưu không thành công, vui lòng thử lại.
        </p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_320px]" style={{ maxWidth: 980 }}>
        <div className="form-box" style={{ margin: 0 }}>
          <dl className="grid gap-3 text-[13.5px]">
            <Row label="Loại đơn">{PARTNER_TYPES[type].label}</Row>
            <Row label="Trạng thái">
              <span className={`sp ${st.cls}`}>{st.label}</span>
            </Row>
            <Row label={type === "reader" ? "Nghệ danh" : type === "affiliate" || type === "academy" ? "Họ tên" : "Doanh nghiệp"}>{name}</Row>
            <Row label="Zalo / SĐT">{String(p.phone ?? "—")}</Row>
            {extra.map(([k, v]) => (
              <Row key={k} label={k}>
                {typeof v === "string" && /^https?:\/\//.test(v) ? (
                  <a href={v} target="_blank" rel="noopener noreferrer" className="text-ora underline">
                    {v}
                  </a>
                ) : (
                  <span className="whitespace-pre-wrap">{typeof v === "string" ? v : JSON.stringify(v)}</span>
                )}
              </Row>
            ))}
            <Row label={type === "reader" ? "Giới thiệu" : type === "b2b" ? "Ngày & địa điểm" : "Ghi chú của khách"}>
              <span className="whitespace-pre-wrap">{message || "—"}</span>
            </Row>
            <Row label="Ngày gửi">{fmt(lead.created_at)}</Row>
          </dl>

          <div className="mt-5 flex flex-wrap gap-2">
            {phone && (
              <a href={`tel:${phone}`} className="act-btn">
                📞 Gọi
              </a>
            )}
            {phone && (
              <a href={`https://zalo.me/${phone.replace(/^\+/, "")}`} target="_blank" rel="noopener noreferrer" className="act-btn">
                💬 Zalo
              </a>
            )}
            {type === "reader" && status === "passed" && (
              <Link href={`/admin/readers/new?tu-don=${lead.id}`} className="btn-main" style={{ padding: "7px 16px", fontSize: 12.5 }}>
                🧑‍🎤 Tạo hồ sơ Reader
              </Link>
            )}
          </div>
        </div>

        <div>
          <form action={updatePartnerAction} className="form-box" style={{ margin: 0 }}>
            <input type="hidden" name="id" value={lead.id} />
            <div className="fg">
              <label htmlFor="status">Trạng thái</label>
              <select id="status" name="status" defaultValue={status}>
                {options.map((s) => (
                  <option key={s} value={s}>
                    {PARTNER_STATUS[s]?.label ?? s}
                  </option>
                ))}
              </select>
              <span className="text-[11px] text-muted">{HINT[type]}</span>
            </div>
            {typeof p.Email === "string" && p.Email && (
              <label className="mb-3 flex items-start gap-2 text-[12.5px] text-ink2">
                <input type="checkbox" name="notify" defaultChecked className="mt-[3px]" />
                <span>Gửi email phản hồi cho {p.Email} khi đổi trạng thái (chỉ các bước có nội dung phản hồi)</span>
              </label>
            )}
            <div className="fg">
              <label htmlFor="note">Ghi chú nội bộ</label>
              <textarea id="note" name="note" rows={5} maxLength={2000} defaultValue={lead.note ?? ""} placeholder="Đã hẹn phỏng vấn 20h thứ 6, đã báo giá 12tr…" />
            </div>
            <button className="btn-main" style={{ width: "100%" }}>
              Lưu
            </button>
          </form>
          {/* Form xóa nằm ngoài form lưu: HTML không cho lồng <form> trong <form>. */}
          <div className="mt-3 flex items-center justify-between text-[11.5px] text-muted">
            <span>Cập nhật {fmt(lead.updated_at)}</span>
            <form action={deletePartnerAction}>
              <input type="hidden" name="id" value={lead.id} />
              <input type="hidden" name="type" value={type} />
              <ConfirmSubmitButton className="act-btn act-del" message={`Xóa đơn của "${name}"? Thao tác này không hoàn tác được.`}>
                Xóa đơn
              </ConfirmSubmitButton>
            </form>
          </div>
        </div>
      </div>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[130px_1fr] gap-3">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</dt>
      <dd className="break-words text-ink2">{children}</dd>
    </div>
  );
}
