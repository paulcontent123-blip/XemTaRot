import "server-only";
import { getSessionToken } from "@/lib/auth";
import { db } from "@/lib/supabase/server";

export const POST_STATUSES = { draft: "Nháp", published: "Đã đăng" } as const;
export type PostStatus = keyof typeof POST_STATUSES;
export const isPostStatus = (v: unknown): v is PostStatus => v === "draft" || v === "published";

export type PostRow = {
  id: string;
  slug: string;
  title: string;
  status: PostStatus;
  category_slug: string | null;
  published_at: string | null;
  updated_at: string;
  chars: number;
};
export type PostList = { total: number; counts: Record<"all" | PostStatus, number>; rows: PostRow[] };

export type PostFull = {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  content: string;
  content_format: string;
  cover_url: string | null;
  category_slug: string | null;
  related_card_slugs: string[];
  meta_title: string | null;
  meta_description: string | null;
  status: PostStatus;
  published_at: string | null;
};

export async function listPosts(opts: { q: string; status: string; category: string; page: number; pageSize: number }): Promise<PostList> {
  const { data, error } = await db().rpc("admin_post_list", {
    p_token: (await getSessionToken()) ?? "",
    p_q: opts.q || (null as unknown as string),
    p_status: isPostStatus(opts.status) ? opts.status : (null as unknown as string),
    p_category: opts.category || (null as unknown as string),
    p_limit: opts.pageSize,
    p_offset: (opts.page - 1) * opts.pageSize,
  });
  if (error) throw new Error(`Không đọc được danh sách bài viết: ${error.message}`);
  return data as unknown as PostList;
}

export async function getPost(id: string): Promise<PostFull | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await db().rpc("admin_post_get", { p_token: (await getSessionToken()) ?? "", p_id: id });
  if (error) throw new Error(`Không đọc được bài viết: ${error.message}`);
  return (data as unknown as PostFull | null) ?? null;
}

/** ISO → giá trị cho ô datetime-local theo giờ Việt Nam. */
export function toVnLocalInput(iso: string | null) {
  if (!iso) return "";
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .formatToParts(new Date(iso))
    .reduce<Record<string, string>>((a, x) => ((a[x.type] = x.value), a), {});
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
