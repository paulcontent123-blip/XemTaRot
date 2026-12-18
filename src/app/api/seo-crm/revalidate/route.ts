import { createHash, timingSafeEqual } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { PATH_OK, seoTag } from "@/lib/seo-crm";

export const dynamic = "force-dynamic";

const digest = (s: string) => createHash("sha256").update(s).digest();

/**
 * Dashboard vea-seo gọi sau khi sửa hoặc hoàn tác một trang, để web làm mới trang đó ngay (thay đổi 014).
 * Chỉ nhận đúng khóa riêng của web này (SEO_SITE_KEY). Chỉ làm mới, không ghi gì và không nhận nội dung nào khác.
 */
export async function POST(request: Request) {
  const key = process.env.SEO_SITE_KEY;
  const given = request.headers.get("x-seo-key") ?? "";
  if (!key || key.length < 16 || !given || !timingSafeEqual(digest(key), digest(given))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as { path?: unknown } | null;
  const path = body?.path;
  if (typeof path !== "string" || !PATH_OK.test(path) || path.includes("..")) {
    return NextResponse.json({ error: "path không hợp lệ" }, { status: 400 });
  }
  revalidateTag(seoTag(path), { expire: 0 });
  revalidatePath(path);
  return NextResponse.json({ ok: true });
}
