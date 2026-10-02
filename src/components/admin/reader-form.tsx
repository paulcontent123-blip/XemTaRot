import Link from "next/link";
import { saveReaderAction } from "@/lib/actions/reader-admin";
import type { AdminReader } from "@/lib/data/admin-readers";

/** Form thêm/sửa Reader (server component: gửi thẳng tới Server Action). */
export type ReaderPrefill = { name: string; experience: string; specialties: string; energy: string; tagline: string };

/** `prefill`: dữ liệu điền sẵn khi tạo Reader từ đơn ứng tuyển (chỉ dùng khi thêm mới). */
export function ReaderForm({ reader, prefill }: { reader?: AdminReader; prefill?: ReaderPrefill }) {
  const isNew = !reader;
  return (
    <form action={saveReaderAction} className="form-box" style={{ maxWidth: 760 }}>
      <input type="hidden" name="mode" value={isNew ? "create" : "update"} />
      {reader && <input type="hidden" name="slug" value={reader.slug} />}
      <div className="fg2">
        <div className="fg">
          <label htmlFor="name">Họ tên *</label>
          <input id="name" name="name" defaultValue={reader?.name ?? prefill?.name} required maxLength={60} placeholder="Luna Nguyễn" />
        </div>
        <div className="fg2">
          <div className="fg">
            <label htmlFor="icon">Biểu tượng</label>
            <input id="icon" name="icon" defaultValue={reader?.icon ?? "🔮"} maxLength={8} />
          </div>
          <div className="fg">
            <label htmlFor="experience_label">Kinh nghiệm *</label>
            <input id="experience_label" name="experience_label" defaultValue={reader?.experience_label ?? prefill?.experience} required maxLength={30} placeholder="4 năm" />
          </div>
        </div>
      </div>
      <div className="fg">
        <label htmlFor="tagline">Giới thiệu ngắn</label>
        <input id="tagline" name="tagline" defaultValue={reader?.tagline ?? prefill?.tagline ?? ""} maxLength={200} placeholder="Chuyên gỡ rối mối quan hệ và người yêu cũ" />
      </div>
      <div className="fg">
        <label htmlFor="specialties">Chuyên môn (mỗi dòng hoặc cách nhau bởi dấu phẩy)</label>
        <textarea id="specialties" name="specialties" rows={2} defaultValue={reader?.specialties.join(", ") ?? prefill?.specialties} placeholder="Tình yêu, Healing, Tiền kiếp" />
      </div>
      <div className="fg">
        <label htmlFor="energy">Năng lượng / cung hoàng đạo</label>
        <input id="energy" name="energy" defaultValue={reader?.energy ?? prefill?.energy ?? ""} maxLength={120} placeholder="Năng lượng số 7 · Chiêm tinh Scorpio" />
      </div>
      <div className="fg2">
        <div className="fg2">
          <div className="fg">
            <label htmlFor="rating">Điểm khởi đầu (0-5)</label>
            <input id="rating" name="rating" type="number" step="0.1" min={0} max={5} defaultValue={reader?.base_rating ?? 5} />
            <span className="text-[11px] text-muted">Cộng với đánh giá thật của khách.</span>
          </div>
          <div className="fg">
            <label>Đang hiển thị</label>
            <div className="text-[13px] text-ink">{reader ? `${Number(reader.rating).toFixed(1)} ★ · ${reader.review_count} đánh giá` : "Tự tính từ điểm khởi đầu và đánh giá thật"}</div>
          </div>
        </div>
        <div className="fg2">
          <div className="fg">
            <label htmlFor="review_count">Số đánh giá khởi đầu</label>
            <input id="review_count" name="review_count" type="number" min={0} defaultValue={reader?.base_count ?? 0} />
          </div>
          <div className="fg">
            <label htmlFor="sort_order">Thứ tự hiển thị</label>
            <input id="sort_order" name="sort_order" type="number" defaultValue={reader?.sort_order ?? 0} />
          </div>
        </div>
      </div>
      <div className="fg">
        <label htmlFor="reviews">Lời đánh giá của khách (mỗi dòng một lời)</label>
        <textarea id="reviews" name="reviews" rows={4} defaultValue={reader?.reviews.join("\n")} />
      </div>
      <label className="mb-4 flex items-center gap-2 text-[13px] text-ink2">
        <input type="checkbox" name="is_active" defaultChecked={reader?.is_active ?? true} /> Đang hoạt động (hiện trên trang chủ và trang đặt lịch)
      </label>
      <div className="flex items-center gap-3">
        <button className="btn-main">{isNew ? "Thêm Reader" : "Lưu thay đổi"}</button>
        <Link href="/admin/readers" className="btn-ghost">
          Hủy
        </Link>
      </div>
    </form>
  );
}
