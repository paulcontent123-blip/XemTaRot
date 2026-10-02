import { DashTopbar } from "@/components/account-shell";
import { PostEditor } from "@/components/admin/post-editor";
import { requireStaff } from "@/lib/auth";
import { getAllCards } from "@/lib/data/cards";
import { getCategories } from "@/lib/data/posts";
import { POST_ERRORS } from "../errors";

export const metadata = { title: "Viết bài mới" };

export default async function NewPostPage(props: PageProps<"/admin/blog/new">) {
  await requireStaff();
  const sp = await props.searchParams;
  const err = POST_ERRORS[String(Array.isArray(sp.saved) ? sp.saved[0] : (sp.saved ?? ""))];
  const [categories, cards] = await Promise.all([getCategories(), getAllCards()]);

  return (
    <>
      <DashTopbar title="📝 Viết bài mới" />
      {err && (
        <p role="alert" className="dash-flash err">
          {err}
        </p>
      )}
      <PostEditor
        initial={{ title: "", slug: "", excerpt: "", content: "", coverUrl: "", categorySlug: "", related: [], metaTitle: "", metaDescription: "", status: "draft", publishedAt: "" }}
        categories={categories.map((c) => ({ value: c.slug, label: `${c.icon} ${c.name}` }))}
        cards={cards.map((c) => ({ value: c.slug, label: `${c.nameEn} — ${c.nameVi}` }))}
      />
    </>
  );
}
