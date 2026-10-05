/**
 * Đoán nhanh phía trình duyệt xem đã đăng nhập chưa (cookie phụ xt_role, khớp ROLE_HINT_COOKIE trong auth.ts) để báo "cần đăng nhập"
 * ngay khi bấm, trước các hiệu ứng. Không phải bằng chứng: server luôn kiểm tra lại phiên thật.
 */
export function hasLoginHint() {
  return /(?:^|;\s*)xt_role=/.test(document.cookie);
}

/** Cookie đánh dấu thiết bị này đã dùng lượt rút thử miễn phí (khách chưa đăng nhập). Server đặt và kiểm tra; trình duyệt chỉ đọc để báo sớm. */
export const GUEST_DRAW_COOKIE = "xt_guest_draw";

export const guestDrawUsed = () => new RegExp(`(?:^|;\\s*)${GUEST_DRAW_COOKIE}=`).test(document.cookie);

/** Được bắt đầu rút bài: đã đăng nhập, hoặc khách chưa dùng lượt rút thử. Server luôn kiểm tra lại. */
export const canDraw = () => hasLoginHint() || !guestDrawUsed();
