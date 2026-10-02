/** Thông báo lỗi khi lưu bài (tham số ?saved= do Server Action gắn vào đường dẫn). */
export const POST_ERRORS: Record<string, string> = {
  title: "Tiêu đề cần từ 3 đến 200 ký tự.",
  slug: "Đường dẫn (slug) chỉ gồm chữ thường không dấu, số và dấu gạch ngang.",
  dup: "Đường dẫn (slug) này đã có bài khác dùng. Vui lòng đổi slug.",
  cover: "Ảnh bìa không hợp lệ. Hãy tải ảnh lên bằng nút \"Tải ảnh lên\".",
  error: "Lưu không thành công, vui lòng thử lại.",
};
