"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessionToken, requireAdmin } from "@/lib/auth";
import { db } from "@/lib/supabase/server";

const PAGE = "/admin/cai-dat";
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function refreshPublic() {
  revalidatePath(PAGE);
  revalidatePath("/");
  revalidatePath("/dat-lich");
  revalidatePath("/hop-tac");
}

export async function saveSettingsAction(formData: FormData) {
  await requireAdmin();
  const token = (await getSessionToken()) ?? "";

  const times = String(formData.get("booking_slot_times") ?? "")
    .split(/[,\s]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  const days = Number.parseInt(String(formData.get("booking_days_ahead") ?? ""), 10);
  const lead = Number.parseInt(String(formData.get("booking_min_lead_hours") ?? ""), 10);
  const hold = Number.parseInt(String(formData.get("booking_hold_hours") ?? ""), 10);
  const bannerHead = String(formData.get("banner_slot_headline") ?? "").trim().slice(0, 200);
  const bannerText = String(formData.get("banner_slot_text") ?? "").trim().slice(0, 300);
  const percent = Number.parseInt(String(formData.get("reader_revenue_percent") ?? ""), 10);

  if (times.length === 0 || times.length > 48 || times.some((t) => !TIME.test(t)) || new Set(times).size !== times.length) redirect(`${PAGE}?saved=times`);
  if (!Number.isInteger(days) || days < 1 || days > 30) redirect(`${PAGE}?saved=days`);
  if (!Number.isInteger(percent) || percent < 1 || percent > 100) redirect(`${PAGE}?saved=percent`);
  if (!Number.isInteger(lead) || lead < 0 || lead > 72 || !Number.isInteger(hold) || hold < 1 || hold > 48) redirect(`${PAGE}?saved=hours`);

  const entries: [string, string][] = [
    ["booking_slot_times", [...times].sort().join(",")],
    ["booking_days_ahead", String(days)],
    ["booking_min_lead_hours", String(lead)],
    ["booking_hold_hours", String(hold)],
    ["banner_slot_headline", bannerHead],
    ["banner_slot_text", bannerText],
    ["reader_revenue_percent", String(percent)],
  ];
  for (const [key, value] of entries) {
    const { error } = await db().rpc("admin_setting_set", { p_token: token, p_key: key, p_value: value });
    if (error) {
      console.error("admin_setting_set:", key, error.message);
      redirect(`${PAGE}?saved=error`);
    }
  }
  refreshPublic();
  redirect(`${PAGE}?saved=1`);
}
