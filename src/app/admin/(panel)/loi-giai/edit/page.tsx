import { notFound } from "next/navigation";
import { DashTopbar } from "@/components/account-shell";
import { MeaningForm } from "@/components/admin/meaning-form";
import { requireStaff } from "@/lib/auth";
import { getAllCards } from "@/lib/data/cards";
import { getMeaning, isOrientation } from "@/lib/data/admin-meanings";
import { getTopics } from "@/lib/data/reference";

export const metadata = { title: "Sửa lời giải" };

export default async function EditMeaningPage(props: PageProps<"/admin/loi-giai/edit">) {
  await requireStaff();
  const sp = await props.searchParams;
  const one = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const o = one("o");
  if (!isOrientation(o)) notFound();

  const [meaning, cards, topics] = await Promise.all([getMeaning(one("card"), one("topic"), o), getAllCards(), getTopics()]);
  if (!meaning) notFound();

  return (
    <>
      <DashTopbar title="🃏 Sửa lời giải" />
      <MeaningForm
        mode="update"
        cards={cards.map((c) => ({ value: c.slug, label: `${c.nameEn} — ${c.nameVi}` }))}
        topics={topics.map((t) => ({ value: t.key, label: `${t.icon} ${t.name}` }))}
        initial={{ cardSlug: meaning.cardSlug, topic: meaning.topic, orientation: meaning.orientation, content: meaning.content }}
      />
    </>
  );
}
