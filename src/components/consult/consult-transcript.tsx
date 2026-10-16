import type { ConsultMessage } from "@/lib/consult";

/** Hiển thị **in đậm** trong lời Reader; phần còn lại là văn bản thuần (không render HTML nên an toàn). */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/g).map((part, i) => (part.startsWith("**") && part.endsWith("**") ? <strong key={i}>{part.slice(2, -2)}</strong> : <span key={i}>{part}</span>))}
    </>
  );
}

/** Một tin nhắn trong cuộc trò chuyện (dùng cả trong hộp thoại lẫn trang xem lại, nên không có state). */
export function ConsultBubble({ m }: { m: Pick<ConsultMessage, "role" | "kind" | "content" | "cards"> }) {
  if (m.role === "user") return <div className="msg-user" style={{ whiteSpace: "pre-line" }}>{m.content}</div>;
  if (m.kind === "cards" && m.cards?.length) {
    return (
      <div className="cs-cards" role="group" aria-label="Các lá bài đã rút">
        {m.cards.map((c) => (
          <div key={`${c.slug}-${c.position}`} className="ai-card-wrap">
            <div className="ai-card on" aria-label={`${c.position}: ${c.nameEn}${c.reversed ? " (ngược)" : ""}`} style={{ cursor: "default" }}>
              <span className="ai-card-face" style={c.reversed ? { transform: "rotate(180deg)" } : undefined}>
                <span className="ai-card-ico">{c.symbol}</span>
                <span className="ai-card-name">{c.nameEn}</span>
              </span>
            </div>
            <span className="ai-card-pos">{c.position}{c.reversed ? " · ngược" : ""}</span>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="msg-ai" style={{ whiteSpace: "pre-line" }}>
      <Rich text={m.content} />
    </div>
  );
}

export function ConsultTranscript({ messages }: { messages: ConsultMessage[] }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {messages.map((m) => (
        <ConsultBubble key={m.id} m={m} />
      ))}
    </div>
  );
}
