"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

/** Nút "Nghe": đọc câu trả lời bằng giọng của trình duyệt (Web Speech API, TechSpec: TTS tùy chọn). Không có gì để cài, không tốn phí; trình duyệt không hỗ trợ thì ẩn nút. */
export function SpeakButton({ text }: { text: string }) {
  // Trình duyệt có hỗ trợ đọc giọng nói không (server render luôn false để HTML khớp lúc hydrate).
  const supported = useSyncExternalStore(
    () => () => {},
    () => "speechSynthesis" in window,
    () => false,
  );
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    // Rời trang / gỡ nút thì dừng đọc.
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  if (!supported) return null;

  function toggle() {
    const synth = window.speechSynthesis;
    if (speaking) {
      synth.cancel();
      setSpeaking(false);
      return;
    }
    // Bỏ ký tự định dạng (**, #, gạch đầu dòng) để giọng đọc không đọc thành tiếng.
    const clean = text.replace(/[*_#`>]+/g, "").replace(/^\s*[-•]\s+/gm, "").trim();
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = "vi-VN";
    const vi = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith("vi"));
    if (vi) u.voice = vi;
    u.rate = 0.95;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    synth.cancel();
    synth.speak(u);
    setSpeaking(true);
  }

  return (
    <button type="button" className="ai-speak" onClick={toggle} aria-pressed={speaking}>
      {speaking ? "⏹ Dừng đọc" : "🔊 Nghe câu trả lời"}
    </button>
  );
}
