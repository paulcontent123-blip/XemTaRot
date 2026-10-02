"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cancelMyBookingAction, rescheduleMyBookingAction } from "@/lib/actions/account";
import { getBookedSlotsAction, type BookedSlot } from "@/lib/actions/booking";


/** Ngày/giờ hiện tại theo giờ Việt Nam (không phụ thuộc múi giờ máy khách). */
function vnNow() {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date())
    .reduce<Record<string, string>>((a, x) => ((a[x.type] = x.value), a), {});
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

function addDays(ymd: string, n: number) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const DOW = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const viDate = (ymd: string) => ymd.split("-").reverse().join("/");
const dayLabel = (ymd: string) => `${DOW[new Date(`${ymd}T00:00:00Z`).getUTCDay()]} ${viDate(ymd).slice(0, 5)}`;

type Props = {
  id: string;
  readerSlug: string;
  date: string;
  time: string;
  times: string[];
  daysAhead: number;
  minLeadHours: number;
  rescheduleLeft: number;
};

/** Nút «Đổi lịch» / «Hủy lịch» của một lịch đã đặt (chỉ hiện khi còn ≥ 24 giờ trước giờ hẹn). */
export function BookingActions({ id, readerSlug, date, time, times, daysAhead, minLeadHours, rescheduleLeft }: Props) {
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "cancel" | "reschedule">("idle");
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [booked, setBooked] = useState<BookedSlot[] | null>(null);
  const [now, setNow] = useState<{ date: string; minutes: number } | null>(null);
  const [pickDate, setPickDate] = useState("");
  const [pickTime, setPickTime] = useState("");

  function openReschedule() {
    setError("");
    const n = vnNow();
    setNow(n);
    setPickDate(n.date);
    setPickTime("");
    setBooked(null);
    setMode("reschedule");
    getBookedSlotsAction(readerSlug).then(setBooked);
  }

  const days = now ? Array.from({ length: daysAhead }, (_, i) => addDays(now.date, i)) : [];
  const disabled = (d: string, t: string) => {
    if (booked?.some((b) => b.d === d && b.t === t)) return true;
    if (d === date && t === time) return true; // khung giờ hiện tại
    if (now) {
      const [h, m] = t.split(":").map(Number);
      const dayOffset = Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${now.date}T00:00:00Z`)) / 86_400_000);
      return dayOffset * 1440 + h * 60 + m < now.minutes + minLeadHours * 60;
    }
    return false;
  };

  function cancel() {
    setError("");
    start(async () => {
      const res = await cancelMyBookingAction(id);
      if (!res.ok) return setError(res.error);
      setMode("idle");
      setNotice(res.paid ? "Đã hủy lịch. Chúng tôi sẽ liên hệ để hoàn tiền cho bạn." : "Đã hủy lịch.");
      router.refresh();
    });
  }

  function reschedule() {
    if (!pickDate || !pickTime) return;
    setError("");
    start(async () => {
      const res = await rescheduleMyBookingAction(id, pickDate, pickTime);
      if (!res.ok) {
        setError(res.error);
        getBookedSlotsAction(readerSlug).then(setBooked);
        return;
      }
      setMode("idle");
      setNotice("Đã đổi lịch.");
      router.refresh();
    });
  }

  if (notice) return <p className="text-[12px] text-muted">✅ {notice}</p>;

  return (
    <div className="flex flex-col items-end gap-2">
      {mode === "idle" && (
        <div className="flex gap-2">
          {rescheduleLeft > 0 && (
            <button type="button" className="act-btn" onClick={openReschedule}>
              Đổi lịch
            </button>
          )}
          <button type="button" className="act-btn act-del" onClick={() => setMode("cancel")}>
            Hủy lịch
          </button>
        </div>
      )}

      {mode === "cancel" && (
        <div className="text-right text-[12.5px]">
          <p className="mb-2 text-ink2">Bạn chắc chắn muốn hủy lịch này?</p>
          <div className="flex justify-end gap-2">
            <button type="button" className="act-btn" onClick={() => setMode("idle")} disabled={pending}>
              Không
            </button>
            <button type="button" className="act-btn act-del" onClick={cancel} disabled={pending}>
              {pending ? "Đang hủy…" : "Xác nhận hủy"}
            </button>
          </div>
        </div>
      )}

      {mode === "reschedule" && (
        <div className="w-full min-w-[230px] text-left text-[12.5px]">
          <div className="fg" style={{ marginBottom: 8 }}>
            <label htmlFor={`rs-d-${id}`}>Ngày mới</label>
            <select
              id={`rs-d-${id}`}
              value={pickDate}
              onChange={(e) => {
                setPickDate(e.target.value);
                setPickTime("");
              }}
            >
              {days.map((d) => (
                <option key={d} value={d}>
                  {dayLabel(d)}
                </option>
              ))}
            </select>
          </div>
          <div className="fg" style={{ marginBottom: 8 }}>
            <label htmlFor={`rs-t-${id}`}>Giờ mới</label>
            <select id={`rs-t-${id}`} value={pickTime} onChange={(e) => setPickTime(e.target.value)} disabled={!booked}>
              <option value="">{booked ? "— Chọn giờ —" : "Đang tải…"}</option>
              {times.map((t) => (
                <option key={t} value={t} disabled={disabled(pickDate, t)}>
                  {t}
                  {disabled(pickDate, t) ? " (không khả dụng)" : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="act-btn" onClick={() => setMode("idle")} disabled={pending}>
              Thôi
            </button>
            <button type="button" className="act-btn" onClick={reschedule} disabled={pending || !pickTime}>
              {pending ? "Đang đổi…" : "Xác nhận đổi"}
            </button>
          </div>
          <p className="mt-2 text-[11px] text-muted">Còn {rescheduleLeft} lần đổi lịch.</p>
        </div>
      )}

      {error && (
        <p role="alert" className="max-w-[260px] text-right text-[12px] text-[#c0392b]">
          {error}
        </p>
      )}
    </div>
  );
}
