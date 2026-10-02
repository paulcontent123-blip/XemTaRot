import Link from "next/link";
import { notFound } from "next/navigation";
import { DashTopbar } from "@/components/account-shell";
import { DeleteLeadButton } from "@/components/admin/delete-lead-button";
import { requireAdmin } from "@/lib/auth";
import { LEAD_STATUSES, LEAD_TYPES, getLead, leadSummary } from "@/lib/data/admin-leads";
import { updateLeadAction } from "@/lib/actions/lead-admin";

export const metadata = { title: "Chi tiết lead" };

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

const KNOWN = new Set(["name", "phone", "email", "message"]);

export default async function LeadDetailPage(props: PageProps<"/admin/leads/[id]">) {
  await requireAdmin();
  const { id } = await props.params;
  const sp = await props.searchParams;
  const lead = await getLead(id);
  if (!lead) notFound();

  const s = leadSummary(lead);
  const phone = s.phone.replace(/[^\d+]/g, "");
  const extra = Object.entries(lead.payload).filter(([k]) => !KNOWN.has(k));
  const saved = sp.saved === "1";
  const failed = sp.saved === "error";

  return (
    <>
      <DashTopbar title={`📋 ${s.name || "Lead"}`}>
        <Link href="/admin/leads" className="btn-ghost" style={{ padding: "7px 16px", fontSize: 13 }}>
          ← Danh sách
        </Link>
      </DashTopbar>

      {saved && (
        <p role="status" className="dash-flash">
          Đã lưu thay đổi.
        </p>
      )}
      {failed && (
        <p role="alert" className="dash-flash err">
          Lưu không thành công, vui lòng thử lại.
        </p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_320px]" style={{ maxWidth: 960 }}>
        <div className="form-box" style={{ margin: 0 }}>
          <dl className="grid gap-3 text-[13.5px]">
            <Row label="Loại">{LEAD_TYPES[lead.type] ?? lead.type}</Row>
            <Row label="Họ tên">{s.name || "—"}</Row>
            <Row label="Zalo / SĐT">{s.phone || "—"}</Row>
            <Row label="Email">{s.email || "—"}</Row>
            <Row label="Ngày gửi">{fmt(lead.created_at)}</Row>
            <Row label="Nội dung">
              <span className="whitespace-pre-wrap">{s.message || "—"}</span>
            </Row>
            {extra.map(([k, v]) => (
              <Row key={k} label={k}>
                <span className="whitespace-pre-wrap">{typeof v === "string" ? v : JSON.stringify(v)}</span>
              </Row>
            ))}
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
            {s.email && (
              <a href={`mailto:${s.email}`} className="act-btn">
                ✉️ Email
              </a>
            )}
          </div>
        </div>

        <div>
        <form action={updateLeadAction} className="form-box" style={{ margin: 0 }}>
          <input type="hidden" name="id" value={lead.id} />
          <div className="fg">
            <label htmlFor="status">Trạng thái</label>
            <select id="status" name="status" defaultValue={lead.status}>
              {Object.entries(LEAD_STATUSES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div className="fg">
            <label htmlFor="note">Ghi chú nội bộ</label>
            <textarea id="note" name="note" rows={6} maxLength={2000} defaultValue={lead.note ?? ""} placeholder="Đã gọi lúc…, khách hẹn…" />
          </div>
          <button className="btn-main" style={{ width: "100%" }}>
            Lưu
          </button>
        </form>
        {/* Form xóa nằm ngoài form lưu: HTML không cho lồng <form> trong <form>. */}
        <div className="mt-3 flex items-center justify-between text-[11.5px] text-muted">
          <span>Cập nhật {fmt(lead.updated_at)}</span>
          <DeleteLeadButton id={lead.id} label={s.name || lead.id} />
        </div>
        </div>
      </div>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_1fr] gap-3">
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</dt>
      <dd className="text-ink2">{children}</dd>
    </div>
  );
}
