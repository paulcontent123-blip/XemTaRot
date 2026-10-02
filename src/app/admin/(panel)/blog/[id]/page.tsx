import { notFound } from "next/navigation";
import { DashTopbar } from "@/components/account-shell";
import { DeletePostButton } from "@/components/admin/delete-post-button";
import { PostEditor } from "@/components/admin/post-editor";
import { requireStaff } from "@/lib/auth";
import { getPost, toVnLocalInput } from "@/lib/data/admin-posts";
import { getAllCards } from "@/lib/data/cards";
import { getCategories } from "@/lib/data/posts";
import { toSafeHtml, type PostFormat } from "@/lib/post-html";
import { POST_ERRORS } from "../errors";

export const metadata = { title: "Sửa bài viết" };

export default async function EditPostPage(props: PageProps<"/admin/blog/[id]">) {
  await requireStaff();
  const { id } = await props.params;
  const sp = await props.searchParams;
  const post = await getPost(id);
  if (!post) notFound();

  const saved = String(Array.isArray(sp.saved) ? sp.saved[0] : (sp.saved ?? ""));
  const err = POST_ERRORS[saved];
  const [categories, cards] = await Promise.all([getCategories(), getAllCards()]);

  return (
    <>
      <DashTopbar title="📝 Sửa bài viết" />
      {saved === "1" && (
        <p role="status" className="dash-flash">
          Đã lưu bài viết.
        </p>
      )}
      {err && (
        <p role="alert" className="dash-flash err">
          {err}
        </p>
      )}
      <PostEditor
        initial={{
          id: post.id,
          title: post.title,
          slug: post.slug,
          excerpt: post.excerpt ?? "",
          // Bài cũ viết bằng Markdown được đổi sang HTML để sửa trong trình soạn (lưu lại sẽ thành HTML).
          content: toSafeHtml(post.content, post.content_format as PostFormat),
          coverUrl: post.cover_url ?? "",
          categorySlug: post.category_slug ?? "",
          related: post.related_card_slugs,
          metaTitle: post.meta_title ?? "",
          metaDescription: post.meta_description ?? "",
          status: post.status,
          publishedAt: toVnLocalInput(post.published_at),
        }}
        categories={categories.map((c) => ({ value: c.slug, label: `${c.icon} ${c.name}` }))}
        cards={cards.map((c) => ({ value: c.slug, label: `${c.nameEn} — ${c.nameVi}` }))}
        deleteSlot={<DeletePostButton id={post.id} label={post.title} text="Xóa bài viết này" />}
      />
    </>
  );
}
