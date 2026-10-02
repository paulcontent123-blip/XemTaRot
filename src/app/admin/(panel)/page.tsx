import Link from "next/link";
import { DashTopbar, StatCard } from "@/components/account-shell";
import { getSessionToken, requireStaff } from "@/lib/auth";
import { getModerationCounts } from "@/lib/data/admin-feedback";
import { leadSummary, listLeads } from "@/lib/data/admin-leads";
import { PARTNER_TYPES, partnerNewCounts, type PartnerType } from "@/lib/data/admin-partner";
import { db } from "@/lib/supabase/server";

export const metadata = { title: "Tổng quan" };

type Today = { pending: number; today: { id: string; time: string; name: string; phone: string; reader: string; plan: string; status: string }[] };

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** TechSpec 3.4 "Tổng quan": 4 chỉ số + Lead mới + Lịch hôm nay (hai khối sau chứa thông tin khách nên chỉ admin thấy). */
export default async function AdminDashboard() {
  const session = await requireStaff();
  const token = (await getSessionToken()) ?? "";
  const isAdmin = session.role === "admin";

  const [cards, meanings, posts, leads, todayRes, newLeads, aiRes, partnerNew] = await Promise.all([
    db().from("cards").select("slug", { count: "exact", head: true }),
    db().from("card_meanings").select("card_slug"),
    db().from("posts").select("id", { count: "exact", head: true }),
    isAdmin ? db().rpc("admin_lead_count", { p_token: token }) : null,
    isAdmin ? db().rpc("admin_today_bookings", { p_token: token }) : null,
    isAdmin ? listLeads({ q: "", type: "", status: "new", page: 1, pageSize: 5 }) : null,
    isAdmin ? db().rpc("admin_ai_stats", { p_token: token }) : null,
    isAdmin ? partnerNewCounts() : null,
  ]);
  const mod = isAdmin ? await getModerationCounts() : null;
  const partnerTotal = Object.values(partnerNew ?? {}).reduce((a, b) => a + (b ?? 0), 0);

  const cardsWithContent = new Set(meanings.data?.map((m) => m.card_slug)).size;
  const totalCards = cards.count ?? 0;
  const today = (todayRes?.data ?? null) as unknown as Today | null;
  const ai = (aiRes?.data ?? null) as unknown as { today: number; total: number } | null;

  return (
    <>
      <DashTopbar title="📊 Tổng quan" />
      <p className="mb-5 text-sm text-muted">Xin chào, {session.displayName ?? session.email} 👋</p>
      <div className="sg4">
        <StatCard icon="🃏" label="Lá bài có lời giải" value={`${cardsWithContent}/${totalCards}`} sub="Lá chưa có lời giải đang bị noindex" color="var(--purple)" />
        <StatCard icon="✍️" label="Đoạn lời giải" value={meanings.data?.length ?? 0} sub="Tối đa 78 lá × 5 chủ đề × 2 chiều" color="var(--ora)" />
        <StatCard icon="📝" label="Bài blog đã đăng" value={posts.count ?? 0} color="#059669" />
        {leads && <StatCard icon="📋" label="Lead từ form liên hệ" value={leads.data ?? 0} color="var(--amb)" />}
        {partnerNew && <StatCard icon="🤝" label="Đơn hợp tác mới" value={partnerTotal} sub={partnerTotal ? (Object.keys(partnerNew) as PartnerType[]).filter((t) => partnerNew[t]).map((t) => `${PARTNER_TYPES[t].label}: ${partnerNew[t]}`).join(" · ") : "Không có đơn cần xử lý"} color="#059669" />}
        {mod && (
          <StatCard
            icon="💬"
            label="Phản hồi mới của khách"
            value={mod.feedbackNew}
            sub={
              <Link href="/admin/phan-hoi" className="text-ora underline">
                Xem phản hồi
              </Link>
            }
            color="#e11d48"
          />
        )}
        {mod && (
          <StatCard
            icon="⭐"
            label="Đánh giá chờ xem xét"
            value={mod.ratingReview}
            sub={
              <Link href="/admin/danh-gia" className="text-ora underline">
                Xem đánh giá Reader
              </Link>
            }
            color="var(--amb)"
          />
        )}
        {ai && <StatCard icon="🤖" label="Câu hỏi AI Tarot hôm nay" value={ai.today} sub={`Tổng cộng ${ai.total} câu`} color="var(--purple)" />}
      </div>

      {isAdmin && (
        <div className="grid gap-4 lg:grid-cols-2" style={{ marginBottom: 18 }}>
          <div className="dcard">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-[13px] font-bold text-ink">📋 Lead mới ({newLeads?.counts.new ?? 0})</div>
              <Link href="/admin/leads?status=new" className="text-[12px] text-ora underline">
                Xem tất cả
              </Link>
            </div>
            {newLeads && newLeads.rows.length > 0 ? (
              <ul className="flex flex-col gap-2 text-[13px]">
                {newLeads.rows.map((l) => {
                  const s = leadSummary(l);
                  return (
                    <li key={l.id} className="flex items-center justify-between gap-3">
                      <Link href={`/admin/leads/${l.id}`} className="min-w-0 truncate text-ink2 hover:text-ora">
                        <strong>{s.name || "(không tên)"}</strong> · {s.phone || s.email}
                      </Link>
                      <span className="whitespace-nowrap text-[11.5px] text-muted">{fmt(l.created_at)}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-[13px] text-muted">Không có lead nào cần xử lý. 🎉</p>
            )}
          </div>

          <div className="dcard">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-[13px] font-bold text-ink">📅 Lịch hôm nay</div>
              <Link href="/admin/bookings?status=pending" className="text-[12px] text-ora underline">
                {today?.pending ?? 0} lịch chờ xác nhận
              </Link>
            </div>
            {today && today.today.length > 0 ? (
              <ul className="flex flex-col gap-2 text-[13px]">
                {today.today.map((b) => (
                  <li key={b.id}>
                    <Link href={`/admin/bookings/${b.id}`} className="text-ink2 hover:text-ora">
                      <strong>{b.time}</strong> · {b.name} · {b.reader} · {b.plan}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-muted">Hôm nay chưa có lịch hẹn nào.</p>
            )}
          </div>
        </div>
      )}

      <div className="dcard">
        <div className="mb-2 text-[13px] font-bold text-ink">🚀 Việc tiếp theo</div>
        <p className="text-[13px] text-muted">
          {totalCards - cardsWithContent > 0 ? (
            <>
              Nhập lời giải cho {totalCards - cardsWithContent} lá bài còn thiếu để các trang ý nghĩa lá bài được Google index, ở mục{" "}
              <Link href="/admin/loi-giai" className="text-ora underline">
                Lời giải lá bài
              </Link>
              .
            </>
          ) : (
            "Cả 78 lá bài đã có lời giải. Hãy viết thêm bài blog để kéo thêm traffic từ khóa."
          )}
        </p>
      </div>
    </>
  );
}
