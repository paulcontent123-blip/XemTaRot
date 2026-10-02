"use server";

import { revalidatePath } from "next/cache";
import { readSheet } from "read-excel-file/node";
import { getSessionToken, requireStaff } from "@/lib/auth";
import { getAllCards } from "@/lib/data/cards";
import { getTopics } from "@/lib/data/reference";
import { MAX_FILE_BYTES, MAX_ROWS, parseCsv, validateRows, type ImportError } from "@/lib/meaning-import";
import { db } from "@/lib/supabase/server";

export type ImportState = {
  status?: "done" | "preview" | "error";
  message?: string;
  total?: number;
  valid?: number;
  inserted?: number;
  updated?: number;
  skipped?: number;
  errors?: ImportError[];
  errorCount?: number;
};

const MAX_SHOWN_ERRORS = 50;

export async function importMeaningsAction(_prev: ImportState, formData: FormData): Promise<ImportState> {
  await requireStaff();

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { status: "error", message: "Vui lòng chọn file .csv hoặc .xlsx." };
  if (file.size > MAX_FILE_BYTES) return { status: "error", message: "File quá lớn (tối đa 2MB)." };

  const name = file.name.toLowerCase();
  let table: (string | null | undefined)[][];
  try {
    if (name.endsWith(".csv") || name.endsWith(".txt")) {
      table = parseCsv(new TextDecoder("utf-8").decode(await file.arrayBuffer()));
    } else if (name.endsWith(".xlsx")) {
      const data = await readSheet(Buffer.from(await file.arrayBuffer())); // sheet đầu tiên
      table = data.map((r) => r.map((c) => (c == null ? "" : String(c))));
    } else {
      return { status: "error", message: "Chỉ hỗ trợ file .csv hoặc .xlsx (nếu là .xls, hãy Lưu thành .xlsx)." };
    }
  } catch (e) {
    console.error("importMeanings read:", e);
    return { status: "error", message: "Không đọc được file. Hãy kiểm tra file có đúng định dạng không." };
  }

  const [cards, topics] = await Promise.all([getAllCards(), getTopics()]);
  const { rows, errors, total } = validateRows(table, { cards, topics });
  if (total > MAX_ROWS) return { status: "error", message: `File có ${total} dòng, tối đa ${MAX_ROWS} dòng mỗi lần nhập.` };

  const base: ImportState = { total, valid: rows.length, errors: errors.slice(0, MAX_SHOWN_ERRORS), errorCount: errors.length };
  if (formData.get("dryRun") === "on") return { ...base, status: "preview" };
  if (rows.length === 0) return { ...base, status: "error", message: errors[0]?.row === 1 ? errors[0].message : "Không có dòng hợp lệ nào để nhập." };

  const { data, error } = await db().rpc("admin_meaning_import", {
    p_token: (await getSessionToken()) ?? "",
    p_rows: rows,
    p_overwrite: formData.get("overwrite") === "on",
  });
  if (error) {
    console.error("admin_meaning_import:", error.message);
    return { ...base, status: "error", message: "Nhập không thành công, vui lòng thử lại." };
  }
  const res = data as { inserted: number; updated: number; skipped: number };
  for (const slug of new Set(rows.map((r) => r.card_slug))) revalidatePath(`/y-nghia-la-bai/${slug}`);
  revalidatePath("/y-nghia-la-bai");
  revalidatePath("/sitemap.xml");
  return { ...base, ...res, status: "done" };
}
