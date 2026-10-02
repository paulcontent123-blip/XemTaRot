import "server-only";
import { cache } from "react";
import { getSessionToken } from "@/lib/auth";
import { db, unwrap } from "@/lib/supabase/server";

export type HubKey = "reader" | "academy" | "b2b" | "affiliate";
export type Hub = { key: HubKey; icon: string; title: string; description: string; features: string[]; buttonLabel: string };
export type Advisor = { id: string; icon: string; name: string; roleTitle: string; years: number; specialties: string; cert: string; photoUrl: string | null; colorFrom: string; colorTo: string };
export type CouncilStat = { id: string; value: string; label: string };
export type Course = { id: string; icon: string; name: string; description: string; price: number; teacher: string; coverUrl: string | null };

export const getHubs = cache(async (): Promise<Hub[]> => {
  const rows = unwrap(await db().from("partnership_hubs").select("*").order("sort_order"), "bảng partnership_hubs");
  return rows.map((r) => ({ key: r.key as HubKey, icon: r.icon, title: r.title, description: r.description, features: r.features, buttonLabel: r.button_label }));
});

export const getAdvisors = cache(async (): Promise<Advisor[]> => {
  const rows = unwrap(await db().from("advisors").select("*").order("sort_order").order("created_at"), "bảng advisors");
  return rows.map((r) => ({
    id: r.id,
    icon: r.icon,
    name: r.name,
    roleTitle: r.role_title,
    years: r.years,
    specialties: r.specialties,
    cert: r.cert,
    photoUrl: r.photo_url,
    colorFrom: r.color_from,
    colorTo: r.color_to,
  }));
});

export const getCouncilStats = cache(async (): Promise<CouncilStat[]> => {
  return unwrap(await db().from("council_stats").select("id, value, label").order("sort_order"), "bảng council_stats");
});

export const getCourses = cache(async (): Promise<Course[]> => {
  const rows = unwrap(await db().from("academy_courses").select("*").order("sort_order").order("created_at"), "bảng academy_courses");
  return rows.map((r) => ({ id: r.id, icon: r.icon, name: r.name, description: r.description, price: r.price, teacher: r.teacher, coverUrl: r.cover_url }));
});

// ── Quản trị (admin) ─────────────────────────────────────────
export type AdminAdvisor = {
  id: string;
  sort_order: number;
  icon: string;
  name: string;
  role_title: string;
  years: number;
  specialties: string;
  cert: string;
  photo_url: string | null;
  color_from: string;
  color_to: string;
  is_active: boolean;
};
export type AdminCourse = { id: string; sort_order: number; icon: string; name: string; description: string; price: number; teacher: string; cover_url: string | null; is_active: boolean };

export async function listAdminAdvisors(): Promise<AdminAdvisor[]> {
  const { data, error } = await db().rpc("admin_advisor_list", { p_token: (await getSessionToken()) ?? "" });
  if (error) throw new Error(`Không đọc được Hội đồng Cố vấn: ${error.message}`);
  return data as unknown as AdminAdvisor[];
}

export async function listAdminCourses(): Promise<AdminCourse[]> {
  const { data, error } = await db().rpc("admin_course_list", { p_token: (await getSessionToken()) ?? "" });
  if (error) throw new Error(`Không đọc được khóa học: ${error.message}`);
  return data as unknown as AdminCourse[];
}

export type AffiliateStats = {
  percent: number;
  clicks: number;
  bookings: number;
  conversion: number;
  commission: number;
  pending: number;
  top: { slug: string; name: string; clicks: number; bookings: number; commission: number }[];
};

export async function getAffiliateStats(): Promise<AffiliateStats> {
  const { data, error } = await db().rpc("admin_affiliate_stats", { p_token: (await getSessionToken()) ?? "" });
  if (error) throw new Error(`Không đọc được thống kê affiliate: ${error.message}`);
  return data as unknown as AffiliateStats;
}
