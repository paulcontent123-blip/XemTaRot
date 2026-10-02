"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { checkVoucherAction, createBookingAction, getBookedSlotsAction, type BookedSlot, type VoucherInfo } from "@/lib/actions/booking";
import { PaymentModal } from "@/components/payment/payment-modal";
import type { BookingPlan } from "@/lib/data/booking";
import type { Reader } from "@/lib/data/home";

type TopicOpt = { key: string; label: string };
type Props = {
  plans: BookingPlan[];
  readers: Reader[];
  topics: TopicOpt[];
  times: string[];
  daysAhead: number;
  /** Phải đặt trước giờ hẹn ít nhất bấy nhiêu giờ (khớp với app_create_booking). */
  minLeadHours: number;
  /** Lịch chưa thanh toán giữ khung giờ bao nhiêu giờ (hiện ở thông báo sau khi đặt). */
  holdHours: number;
  initialPlan: string;
  initialReader: string | null;
  initialVoucher: string;
  /** slug Reader của link affiliate người dùng đi vào (xemtarot.com.vn/<slug>) */
  initialRef: string;
};

const DOW = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const stars = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);
const money = (n: number) => n.toLocaleString("vi-VN");
/** Số Reader mỗi trang ở bước chọn Reader. */
const READERS_PER_PAGE = 6;

/** Ngày/giờ hiện tại theo giờ Việt Nam (không phụ thuộc múi giờ máy khách). */
function vnNow() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date())
    .reduce<Record<string, string>>((a, p) => ((a[p.type] = p.value), a), {});
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** Cộng ngày trên chuỗi YYYY-MM-DD (dùng UTC để không lệch múi giờ). */
function addDays(ymd: string, n: number) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return { ymd: d.toISOString().slice(0, 10), dow: d.getUTCDay(), day: d.getUTCDate(), month: d.getUTCMonth() + 1 };
}

const viDate = (ymd: string) => ymd.split("-").reverse().join("/");

/**
 * Luồng đặt lịch theo thiết kế gốc: chọn gói → chọn Reader → chọn ngày + khung giờ → điền thông tin → xác nhận.
 * Khung giờ được khóa ở database khi đặt xong; nếu vừa có người đặt trước, báo lỗi và tải lại danh sách khung giờ.
 */
export function BookingFlow({ plans, readers, topics, times, daysAhead, minLeadHours, holdHours, initialPlan, initialReader, initialVoucher, initialRef }: Props) {
  const [planSlug, setPlanSlug] = useState(plans.some((p) => p.slug === initialPlan) ? initialPlan : (plans.find((p) => p.isHot) ?? plans[0]).slug);
  const [readerSlug, setReaderSlug] = useState<string | null>(readers.some((r) => r.slug === initialReader) ? initialReader : null);
  // Vào trang với ?reader=... thì mở đúng trang chứa Reader đó.
  const [readerPage, setReaderPage] = useState(() => {
    const i = readers.findIndex((r) => r.slug === initialReader);
    return i >= 0 ? Math.floor(i / READERS_PER_PAGE) + 1 : 1;
  });
  const readerPages = Math.max(1, Math.ceil(readers.length / READERS_PER_PAGE));
  const shownReaders = readers.slice((readerPage - 1) * READERS_PER_PAGE, readerPage * READERS_PER_PAGE);
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [booked, setBooked] = useState<BookedSlot[] | null>(null);
  const [form, setForm] = useState({ name: "", phone: "", email: "", topic: "", notes: "" });
  const [errors, setErrors] = useState<{ message?: string; fields?: Record<string, string> }>({});
  const [done, setDone] = useState<{ id: string; reader: string; plan: string; amount: number; date: string; time: string; voucher: boolean } | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [submitting, startSubmit] = useTransition();
  const panel = useRef<HTMLDivElement>(null);

  // Voucher chỉ áp dụng khi đang chọn đúng gói của voucher; chọn gói khác thì đặt lịch trả phí bình thường và mã vẫn được giữ nguyên.
  const [voucherInput, setVoucherInput] = useState(initialVoucher);
  const [voucher, setVoucher] = useState<VoucherInfo | null>(null);
  const [voucherMsg, setVoucherMsg] = useState<string | null>(null);
  const [checking, startCheck] = useTransition();
  const plan = plans.find((p) => p.slug === planSlug) ?? plans[0];
  const voucherApplies = !!voucher && voucher.planSlug === plan.slug;
  const price = voucherApplies ? 0 : plan.price;

  function applyVoucher(code: string) {
    setVoucherMsg(null);
    startCheck(async () => {
      const res = await checkVoucherAction(code);
      if (res.ok) {
        setVoucher(res.voucher);
        if (plans.some((p) => p.slug === res.voucher.planSlug)) setPlanSlug(res.voucher.planSlug); // gợi ý sẵn gói của voucher, vẫn đổi được
      }
      else {
        setVoucher(null);
        setVoucherMsg(res.error);
      }
    });
  }

  // Vào trang với ?voucher=... (từ thiệp) thì kiểm tra mã ngay.
  useEffect(() => {
    if (initialVoucher) checkVoucherAction(initialVoucher).then((res) => {
      if (!res.ok) return setVoucherMsg(res.error);
      setVoucher(res.voucher);
      setPlanSlug(res.voucher.planSlug);
    });
  }, [initialVoucher]);
  const reader = readers.find((r) => r.slug === readerSlug) ?? null;
  const [now, setNow] = useState<{ date: string; minutes: number } | null>(null);

  // Giờ Việt Nam chỉ tính phía client (sau khi tải trang) để HTML server và client không lệch nhau.
  useEffect(() => {
    const tick = () => setNow(vnNow());
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, []);

  const days = useMemo(() => (now ? Array.from({ length: daysAhead }, (_, i) => addDays(now.date, i)) : []), [now, daysAhead]);
  const activeDate = date ?? days[0]?.ymd ?? null;

  function loadBooked(slug: string) {
    setBooked(null);
    getBookedSlotsAction(slug).then(setBooked);
  }

  // Vào trang với ?reader=... thì tải khung giờ ngay.
  useEffect(() => {
    if (initialReader && readers.some((r) => r.slug === initialReader)) getBookedSlotsAction(initialReader).then(setBooked);
  }, [initialReader, readers]);

  function chooseReader(slug: string) {
    setReaderSlug(slug);
    setDate(null);
    setTime(null);
    setErrors({});
    setDone(null);
    loadBooked(slug);
    setTimeout(() => panel.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  const isTaken = (d: string, t: string) => !!booked?.some((b) => b.d === d && b.t === t);
  /** Khung giờ chưa đủ thời gian chuẩn bị: tính xuyên ngày theo số phút từ 00:00 hôm nay (giờ Việt Nam). */
  const isPast = (d: string, t: string) => {
    if (!now) return false;
    const [h, m] = t.split(":").map(Number);
    const dayOffset = Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${now.date}T00:00:00Z`)) / 86_400_000);
    return dayOffset * 1440 + h * 60 + m < now.minutes + minLeadHours * 60;
  };

  function submit() {
    if (!reader || !activeDate || !time) return;
    setErrors({});
    startSubmit(async () => {
      const res = await createBookingAction({ reader: reader.slug, plan: plan.slug, date: activeDate, time, ...form, topic: form.topic || undefined, notes: form.notes || undefined, voucher: voucherApplies ? voucherInput : undefined, ref: initialRef || undefined });
      if (res.ok) {
        setDone({ id: res.id, reader: reader.name, plan: plan.name, amount: price, date: activeDate, time, voucher: res.voucher });
        setPayOpen(!res.voucher);
        if (res.voucher) applyVoucher(voucherInput); // cập nhật số buổi còn lại (vẫn ở gói của voucher)
        setTime(null);
        setForm({ name: "", phone: "", email: "", topic: "", notes: "" });
        return;
      }
      setErrors({ message: res.error, fields: res.fieldErrors });
      if (res.slotTaken) {
        setTime(null);
        loadBooked(reader.slug);
      }
    });
  }

  return (
    <>
      <div className="voucher-box">
        <div className="voucher-title">🎁 Bạn có mã quà tặng?</div>
        {voucher ? (
          <div className="voucher-ok">
            <span>
              ✓ Mã hợp lệ: <strong>{voucher.packageName}</strong> — miễn phí <strong>{voucher.planName}</strong>, còn <strong>{voucher.remaining}</strong> buổi, hạn dùng đến {new Date(voucher.expiresAt).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}.
              {!voucherApplies && (
                <>
                  <br />
                  <em>Bạn đang chọn gói khác nên sẽ thanh toán bình thường — mã vẫn được giữ, chọn lại {voucher.planName} nếu muốn dùng mã.</em>
                </>
              )}
            </span>
            <button
              type="button"
              className="act-btn"
              onClick={() => {
                setVoucher(null);
                setVoucherInput("");
              }}
            >
              Bỏ mã
            </button>
          </div>
        ) : (
          <form
            className="voucher-form"
            onSubmit={(e) => {
              e.preventDefault();
              applyVoucher(voucherInput);
            }}
          >
            <input value={voucherInput} onChange={(e) => setVoucherInput(e.target.value)} placeholder="XT-XXXX-XXXX" maxLength={30} aria-label="Mã quà tặng" autoCapitalize="characters" />
            <button className="btn-main" style={{ padding: "9px 20px", fontSize: 13 }} disabled={checking || !voucherInput.trim()}>
              {checking ? "Đang kiểm tra…" : "Áp dụng"}
            </button>
          </form>
        )}
        {voucherMsg && !voucher && (
          <p role="alert" className="mt-2 text-[12.5px] text-rose">
            {voucherMsg}
          </p>
        )}
      </div>

      <div className="goi-grid">
        {plans.map((p) => (
          <div key={p.slug} id={p.slug} className={`goi${p.isHot ? " hot" : ""}${p.slug === planSlug ? " sel" : ""}`} onClick={() => setPlanSlug(p.slug)}>
            <div className="goi-ico">{p.icon}</div>
            <div className="goi-name">{p.name}</div>
            <div className="goi-time">{p.timeLabel}</div>
            <div className="goi-price">
              {money(p.price)}
              <span> VNĐ</span>
            </div>
            {p.originalPrice ? <div className="goi-orig">Giá gốc {money(p.originalPrice)}đ</div> : <div className="goi-orig" style={{ textDecoration: "none" }}>&nbsp;</div>}
            <ul className="goi-feats">
              {p.features.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <button type="button" className={`goi-btn ${p.slug === planSlug ? "pri" : "out"}`} aria-pressed={p.slug === planSlug} onClick={() => setPlanSlug(p.slug)}>
              {p.slug === planSlug ? (voucher && p.slug === voucher.planSlug ? "🎁 Miễn phí bằng voucher" : "✓ Đã chọn gói này") : voucher && p.slug === voucher.planSlug ? "🎁 Chọn để dùng voucher" : "Chọn gói này"}
            </button>
          </div>
        ))}
      </div>

      <div id="reader" className="mt-9">
        <div className="sec-label" style={{ marginBottom: 14 }}>
          Chọn Reader yêu thích
        </div>
        <div className="reader-grid">
          {shownReaders.map((r) => (
            <div key={r.slug} className={`rc${r.slug === readerSlug ? " sel" : ""}`}>
              <div className="rc-avatar">{r.icon}</div>
              <div className="rc-name">{r.name}</div>
              <div className="rc-exp">{r.experienceLabel} kinh nghiệm</div>
              <div className="rc-stars">
                {stars(r.stars)} ({r.reviewCount} đánh giá)
              </div>
              <div className="rc-specs">
                {r.specialties.map((s) => (
                  <span key={s} className="rc-tag">
                    {s}
                  </span>
                ))}
              </div>
              {r.energy && <div className="rc-energy">{r.energy}</div>}
              <button type="button" className="rc-btn" onClick={() => chooseReader(r.slug)}>
                Đặt lịch với {r.name.split(" ")[0]}
              </button>
            </div>
          ))}
        </div>
        {readerPages > 1 && (
          <nav aria-label="Phân trang Reader" className="mt-4 flex items-center justify-center gap-3 text-[12.5px] text-muted">
            <button type="button" className="act-btn" onClick={() => setReaderPage((p) => p - 1)} disabled={readerPage <= 1}>
              ← Trước
            </button>
            <span>
              Trang {readerPage}/{readerPages} · {readers.length} Reader
            </span>
            <button type="button" className="act-btn" onClick={() => setReaderPage((p) => p + 1)} disabled={readerPage >= readerPages}>
              Sau →
            </button>
          </nav>
        )}
      </div>

      {(reader || done) && (
        <div ref={panel} className="ts-panel" aria-live="polite">
          {done ? (
            <div className="ts-done">
              <div className="ts-done-ico">✅</div>
              <h2 className="ts-done-title">Đã đặt lịch thành công!</h2>
              <p className="ts-done-text">
                {done.plan} với <strong>{done.reader}</strong> vào <strong>{done.time}</strong> ngày <strong>{viDate(done.date)}</strong>. {done.voucher ? "Đã dùng 1 buổi từ voucher quà tặng, không cần thanh toán. Reader sẽ xác nhận lịch và liên hệ qua Zalo." : "Hoàn tất thanh toán để Reader xác nhận lịch và liên hệ qua Zalo."}{done.voucher ? " Khung giờ này đã được giữ cho bạn." : ` Khung giờ được giữ cho bạn trong ${holdHours} giờ để thanh toán; quá thời gian này lịch sẽ tự hủy.`}
              </p>
              {!done.voucher && (
                <>
                  <button type="button" className="btn-main mb-3" onClick={() => setPayOpen(true)}>
                    💳 Thanh toán ngay · {money(done.amount)}đ
                  </button>
                  <br />
                </>
              )}
              <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                  setDone(null);
                  if (reader) loadBooked(reader.slug);
                }}
              >
                Đặt thêm một lịch khác
              </button>
            </div>
          ) : (
            reader && (
              <>
                <div className="ts-head">
                  <div>
                    <div className="sec-label" style={{ marginBottom: 4 }}>
                      📅 Chọn khung giờ
                    </div>
                    <div className="text-[11.5px] text-muted" style={{ marginBottom: 6 }}>
                      Chỉ chọn được khung giờ cách hiện tại ít nhất {minLeadHours} tiếng.
                    </div>
                    <div className="ts-reader">
                      {reader.icon} {reader.name}
                    </div>
                    <div className="ts-plan">
                      {plan.name} · {voucherApplies ? "Miễn phí (voucher)" : `${money(plan.price)}đ`} · {plan.timeLabel}
                    </div>
                  </div>
                  <button type="button" className="ts-close" onClick={() => setReaderSlug(null)}>
                    ✕ Đóng
                  </button>
                </div>

                <div className="ts-dates" role="tablist" aria-label="Chọn ngày">
                  {days.map((d, i) => (
                    <button
                      key={d.ymd}
                      type="button"
                      role="tab"
                      aria-selected={d.ymd === activeDate}
                      className={`ts-date${d.ymd === activeDate ? " on" : ""}`}
                      onClick={() => {
                        setDate(d.ymd);
                        setTime(null);
                      }}
                    >
                      <span className="ts-dow">{i === 0 ? "Hôm nay" : DOW[d.dow]}</span>
                      <span className="ts-day">{d.day}</span>
                      <span className="ts-mon">Th{d.month}</span>
                    </button>
                  ))}
                </div>

                <div className="ts-slots">
                  {times.map((t) => {
                    const unavailable = !activeDate || booked === null || isTaken(activeDate, t) || isPast(activeDate, t);
                    const taken = !!activeDate && isTaken(activeDate, t);
                    return (
                      <button
                        key={t}
                        type="button"
                        disabled={unavailable}
                        aria-pressed={time === t}
                        className={`ts-slot${time === t ? " on" : ""}`}
                        onClick={() => {
                          setTime(t);
                          setErrors({});
                        }}
                      >
                        <span>{t}</span>
                        <small>{booked === null ? "Đang tải…" : taken ? "Đã đặt" : activeDate && isPast(activeDate, t) ? "Đã qua" : "Còn trống"}</small>
                      </button>
                    );
                  })}
                </div>

                {time && activeDate && (
                  <div className="ts-confirm">
                    <div className="ts-confirm-sum">
                      📅 {viDate(activeDate)} · ⏰ {time} — {plan.name}
                      <small>Giờ này sẽ được khóa sau khi xác nhận</small>
                    </div>
                    {errors.message && (
                      <p role="alert" className="ts-err">
                        {errors.message}
                      </p>
                    )}
                    <div className="fg2">
                      <div className="fg">
                        <label htmlFor="bk-name">Họ tên *</label>
                        <input id="bk-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Nguyễn Thị A" autoComplete="name" aria-invalid={!!errors.fields?.name} />
                        {errors.fields?.name && <span className="fg-err">{errors.fields.name}</span>}
                      </div>
                      <div className="fg">
                        <label htmlFor="bk-phone">Zalo / SĐT *</label>
                        <input id="bk-phone" type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="0912 xxx xxx" autoComplete="tel" aria-invalid={!!errors.fields?.phone} />
                        {errors.fields?.phone && <span className="fg-err">{errors.fields.phone}</span>}
                      </div>
                    </div>
                    <div className="fg">
                      <label htmlFor="bk-email">Email (để nhận xác nhận lịch)</label>
                      <input id="bk-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="email@gmail.com" autoComplete="email" aria-invalid={!!errors.fields?.email} />
                      {errors.fields?.email && <span className="fg-err">{errors.fields.email}</span>}
                    </div>
                    <div className="fg">
                      <label htmlFor="bk-topic">Chủ đề</label>
                      <select id="bk-topic" value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })}>
                        <option value="">— Chưa chọn —</option>
                        {topics.map((t) => (
                          <option key={t.key} value={t.key}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="fg">
                      <label htmlFor="bk-notes">Điều bạn muốn hỏi (tùy chọn)</label>
                      <textarea id="bk-notes" rows={3} maxLength={1000} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Chia sẻ ngắn về tình huống của bạn…" />
                    </div>
                    <button type="button" className="btn-main" disabled={submitting} onClick={submit} style={{ fontSize: 13, padding: "11px 24px" }}>
                      {submitting ? "Đang đặt lịch…" : "✅ Xác nhận đặt lịch"}
                    </button>
                  </div>
                )}
              </>
            )
          )}
        </div>
      )}

      {done && !done.voucher && (
        <PaymentModal
          open={payOpen}
          onClose={() => setPayOpen(false)}
          item={{
            kind: "booking",
            ref: done.id,
            title: `Thanh toán ${done.plan}`,
            subtitle: (
              <>
                {money(done.amount)}đ cho buổi xem bài với <strong className="text-ink">{done.reader}</strong> lúc {done.time} ngày {viDate(done.date)}.
              </>
            ),
            summary: `${done.plan} · ${done.time} ${viDate(done.date)}`,
            amount: done.amount,
            confirmLabel: "Xác nhận thanh toán",
          }}
        />
      )}
    </>
  );
}
