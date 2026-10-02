/**
 * Đoán nhanh phía trình duyệt xem đã đăng nhập chưa (cookie phụ xt_role, khớp ROLE_HINT_COOKIE trong auth.ts) để báo "cần đăng nhập"
 * ngay khi bấm, trước các hiệu ứng. Không phải bằng chứng: server luôn kiểm tra lại phiên thật.
 */
export function hasLoginHint() {
  return /(?:^|;\s*)xt_role=/.test(document.cookie);
}
