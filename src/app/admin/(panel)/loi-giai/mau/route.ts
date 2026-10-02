import { requireStaff } from "@/lib/auth";
import { getAllCards } from "@/lib/data/cards";
import { getAllMeanings } from "@/lib/data/admin-meanings";
import { getTopics } from "@/lib/data/reference";

const q = (s: string) => `"${s.replace(/"/g, '""')}"`;

/** File CSV mẫu (?loai=mau) hoặc danh sách các đoạn còn thiếu để điền (?loai=thieu). Có BOM để Excel đọc đúng tiếng Việt. */
export async function GET(req: Request) {
  await requireStaff();
  const loai = new URL(req.url).searchParams.get("loai");
  const lines = ["card,topic,orientation,content"];

  if (loai === "thieu") {
    const [cards, topics, meanings] = await Promise.all([getAllCards(), getTopics(), getAllMeanings()]);
    const have = new Set(meanings.map((m) => `${m.cardSlug}:${m.topic}:${m.orientation}`));
    for (const c of cards)
      for (const t of topics)
        for (const o of ["upright", "reversed"] as const)
          if (!have.has(`${c.slug}:${t.key}:${o}`)) lines.push([c.nameEn, t.name, o === "upright" ? "Xuôi" : "Ngược", ""].map(q).join(","));
  } else {
    lines.push(
      ["The Fool", "Tình yêu", "Xuôi", "Nội dung lời giải cho lá The Fool, chủ đề tình yêu, chiều xuôi (ít nhất 20 ký tự)."].map(q).join(","),
      ["Ace of Cups", "Công việc", "Xuôi", "Nội dung lời giải cho lá Ace of Cups, chủ đề công việc, chiều xuôi (ít nhất 20 ký tự)."].map(q).join(","),
    );
  }

  return new Response(`﻿${lines.join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="loi-giai-${loai === "thieu" ? "con-thieu" : "mau"}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
