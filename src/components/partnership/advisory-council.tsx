import Image from "next/image";
import type { Advisor, CouncilStat } from "@/lib/data/partnership";

/** Hội đồng Cố vấn & Sát hạch Chuyên môn (TechSpec 3.2): xây dựng niềm tin — 3 thành viên + 3 chỉ số. Dữ liệu từ database, ảnh đại diện lưu trên Cloudinary. */
export function AdvisoryCouncil({ advisors, stats }: { advisors: Advisor[]; stats: CouncilStat[] }) {
  if (advisors.length === 0 && stats.length === 0) return null;
  return (
    <div className="council">
      <div style={{ textAlign: "center" }}>
        <div className="council-kicker">🏛 Tổ chức uy tín bậc nhất Việt Nam</div>
        <h2 className="council-title">Hội đồng Cố vấn &amp; Sát hạch Chuyên môn</h2>
        <p className="council-intro">
          Mọi Reader trên nền tảng đều phải trải qua <strong>3 vòng Phỏng vấn năng lượng thực địa</strong> và đạt chứng chỉ nội bộ của <strong>XemTarot Academy</strong> trước khi được kết nối với khách hàng.
        </p>
      </div>

      {advisors.length > 0 && (
        <div className="council-grid">
          {advisors.map((a) => (
            <div key={a.id} className="advisor">
              <div className="advisor-ava" style={{ background: `linear-gradient(135deg, ${a.colorFrom}, ${a.colorTo})` }}>
                {a.photoUrl ? <Image src={a.photoUrl} alt={a.name} fill sizes="72px" className="object-cover" /> : a.icon}
              </div>
              <div className="advisor-name">{a.name}</div>
              <div className="advisor-role">
                {a.roleTitle}
                {a.years > 0 ? ` · ${a.years} năm kinh nghiệm` : ""}
              </div>
              {a.specialties && <div className="advisor-spec">Chuyên: {a.specialties}</div>}
              {a.cert && <div className="advisor-cert">🏅 {a.cert}</div>}
            </div>
          ))}
        </div>
      )}

      {stats.length > 0 && (
        <div className="council-stats">
          {stats.map((s) => (
            <div key={s.id} className="council-stat">
              <strong>{s.value}</strong>
              <span>{s.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
