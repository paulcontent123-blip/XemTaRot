import { DashTopbar } from "@/components/account-shell";
import { MeaningForm } from "@/components/admin/meaning-form";
import { requireStaff } from "@/lib/auth";
import { getAllCards } from "@/lib/data/cards";
import { isOrientation } from "@/lib/data/admin-meanings";
import { getTopics } from "@/lib/data/reference";

export const metadata = { title: "Thêm lời giải" };

export default async function NewMeaningPage(props: PageProps<"/admin/loi-giai/new">) {
  await requireStaff();
  const sp = await props.searchParams;
  const one = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const [cards, topics] = await Promise.all([getAllCards(), getTopics()]);
  const o = one("o");

  return (
    <>
      <DashTopbar title="🃏 Thêm lời giải" />
      <MeaningForm
        mode="create"
        cards={cards.map((c) => ({ value: c.slug, label: `${c.nameEn} — ${c.nameVi}` }))}
        topics={topics.map((t) => ({ value: t.key, label: `${t.icon} ${t.name}` }))}
        initial={{ cardSlug: one("card"), topic: one("topic"), orientation: isOrientation(o) ? o : "upright", content: "" }}
      />
    </>
  );
}
