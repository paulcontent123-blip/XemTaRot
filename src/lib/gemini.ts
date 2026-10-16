import "server-only";

/**
 * Gọi Google Gemini (REST, không cần SDK). Khóa và tên model đọc từ .env (GEMINI_API_KEY, GEMINI_MODEL).
 * - Model 3.x mặc định "suy nghĩ" và tính vào maxOutputTokens → câu trả lời bị cắt giữa chừng; đặt thinkingLevel "minimal".
 * - Dịch vụ thỉnh thoảng trả 503/429 (quá tải) → thử lại vài lần với thời gian chờ tăng dần.
 */
export class GeminiError extends Error {
  constructor(
    message: string,
    /** true nếu lỗi do nội dung bị chặn bởi bộ lọc an toàn (thử lại cũng vô ích) */
    readonly blocked = false,
  ) {
    super(message);
  }
}

type GenerateOptions = { system: string; user: string; maxTokens?: number; temperature?: number; /** true = bắt buộc trả JSON hợp lệ (responseMimeType) */ json?: boolean };

const RETRYABLE = new Set([429, 500, 502, 503, 504]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function geminiModel() {
  return process.env.GEMINI_MODEL ?? "";
}

export async function geminiGenerate({ system, user, maxTokens = 900, temperature = 0.9, json = false }: GenerateOptions): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;
  if (!key || !model) throw new GeminiError("Thiếu GEMINI_API_KEY hoặc GEMINI_MODEL trong .env");

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const makeBody = (thinking: Record<string, unknown> | null) =>
    JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: { maxOutputTokens: maxTokens, temperature, ...(json ? { responseMimeType: "application/json" } : {}), ...(thinking ? { thinkingConfig: thinking } : {}) },
    });

  let thinking: Record<string, unknown> | null = { thinkingLevel: "minimal" };
  let lastError = "";
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt > 0) await sleep(700 * attempt);
    let res: Response;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: makeBody(thinking),
        signal: AbortSignal.timeout(30_000),
        cache: "no-store",
      });
    } catch (e) {
      lastError = e instanceof Error ? e.message : "network";
      continue;
    }

    if (res.status === 400 && thinking) {
      // Model không hỗ trợ thinkingLevel → thử tắt suy nghĩ bằng ngân sách 0, rồi bỏ hẳn cấu hình.
      thinking = "thinkingLevel" in thinking ? { thinkingBudget: 0 } : null;
      attempt--;
      continue;
    }
    if (RETRYABLE.has(res.status)) {
      lastError = `HTTP ${res.status}`;
      continue;
    }
    if (!res.ok) {
      const detail = (await res.text().catch(() => "")).slice(0, 300);
      throw new GeminiError(`Gemini lỗi ${res.status}: ${detail}`);
    }

    const data = (await res.json()) as {
      candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
      promptFeedback?: { blockReason?: string };
    };
    if (data.promptFeedback?.blockReason) throw new GeminiError(`Nội dung bị chặn: ${data.promptFeedback.blockReason}`, true);
    const cand = data.candidates?.[0];
    const text = (cand?.content?.parts ?? [])
      .filter((p) => !p.thought)
      .map((p) => p.text ?? "")
      .join("")
      .trim();
    if (!text) {
      if (cand?.finishReason === "SAFETY" || cand?.finishReason === "PROHIBITED_CONTENT") throw new GeminiError("Nội dung bị chặn", true);
      lastError = `empty (${cand?.finishReason ?? "no candidate"})`;
      continue;
    }
    return text;
  }
  throw new GeminiError(`Gemini không phản hồi: ${lastError}`);
}
