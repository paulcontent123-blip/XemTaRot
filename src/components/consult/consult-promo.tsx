"use client";

import { useState } from "react";
import type { ConsultConfig } from "@/lib/consult";
import { ConsultDialog } from "./consult-dialog";

const money = (n: number) => `${n.toLocaleString("vi-VN")}đ`;

/** Khối giới thiệu "Trả lời câu hỏi tổng hợp" ở trang Đặt lịch; bấm nút để mở hộp thoại. */
export function ConsultPromo({ config, loggedIn, autoOpen }: { config: ConsultConfig; loggedIn: boolean; autoOpen?: boolean }) {
  const [open, setOpen] = useState(!!autoOpen);

  return (
    <>
      <section className="cs-promo" aria-labelledby="cs-promo-title">
        <div>
          <div className="cs-promo-t" id="cs-promo-title">
            💬 Trả lời câu hỏi tổng hợp
          </div>
          <p className="cs-promo-d">
            Có nhiều điều muốn hỏi nhưng chưa cần xem bài 1-1 cả buổi? Hãy đặt câu hỏi về tình cảm, công việc, tài chính hay bất cứ điều gì bạn trăn trở. Reader sẽ hỏi thêm để hiểu đúng tình huống, rút bài, luận giải theo ý nghĩa từng lá và giải đáp tiếp các thắc mắc ngay trong một hộp thoại riêng tư — bạn xem lại được bất cứ lúc nào.
          </p>
          <div className="cs-facts">
            <span>⏱ {config.minutes} phút / phiên</span>
            <span>❓ Tối đa {config.max_questions} câu hỏi</span>
            <span>🔮 Rút bài &amp; luận giải riêng cho bạn</span>
            <span>💾 Lưu lại để xem lại</span>
          </div>
        </div>
        <div className="cs-promo-cta">
          <div className="cs-price">
            {config.payment_required ? money(config.price) : "Miễn phí"} <span>{config.payment_required ? "/ phiên" : "thời gian thử nghiệm"}</span>
          </div>
          <button type="button" className="btn-main" style={{ marginTop: 12, width: "100%" }} onClick={() => setOpen(true)}>
            Đặt câu hỏi ngay
          </button>
          {!loggedIn && <div className="cs-note">Cần đăng nhập để sử dụng</div>}
        </div>
      </section>
      <ConsultDialog open={open} onClose={() => setOpen(false)} config={config} loggedIn={loggedIn} loginNext="/dat-lich?tu-van=1" />
    </>
  );
}
