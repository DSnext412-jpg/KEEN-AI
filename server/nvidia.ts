const DEFAULT_BASE_URL = "https://integrate.api.nvidia.com/v1";
const DEFAULT_MODEL = "minimaxai/minimax-m3.1-flash";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

/** Normalizes the OpenAI-style snake_case usage payload, if present. */
function parseUsage(raw: unknown): TokenUsage | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  const prompt = Number(value.prompt_tokens);
  const completion = Number(value.completion_tokens);
  const total = Number(value.total_tokens);
  if (![prompt, completion, total].every(Number.isFinite)) return null;
  return { promptTokens: prompt, completionTokens: completion, totalTokens: total };
}

export function getNvidiaConfig() {
  const apiKey = process.env.NVIDIA_API_KEY;
  if (!apiKey) throw new Error("NVIDIA_API_KEY must be set");

  return {
    apiKey,
    baseUrl: (process.env.NVIDIA_BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, ""),
    model: process.env.NVIDIA_MODEL || DEFAULT_MODEL,
  };
}

/**
 * Streams an OpenAI-compatible chat completion from NVIDIA NIM and yields
 * text deltas as they arrive.
 */
export async function* streamChatCompletion(
  messages: ChatMessage[],
  options: { signal?: AbortSignal; onUsage?: (usage: TokenUsage) => void } = {},
): AsyncGenerator<string> {
  const { apiKey, baseUrl, model } = getNvidiaConfig();

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify({
      model,
      messages,
      stream: true,
      // Ask NVIDIA for a final chunk carrying exact token counts.
      stream_options: { include_usage: true },
      temperature: 0.7,
      max_tokens: 2048,
      // Reasoning models (e.g. minimax) otherwise emit a long hidden
      // reasoning phase before the visible answer. Disable it when supported.
      chat_template_kwargs: { thinking: false },
    }),
    signal: options.signal,
  });

  if (!res.ok || !res.body) {
    const detail = await res.text().catch(() => "");
    throw new Error(
      `NVIDIA API request failed (${res.status} ${res.statusText})${
        detail ? `: ${detail.slice(0, 500)}` : ""
      }`,
    );
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;

        const payload = trimmed.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;

        try {
          const chunk = JSON.parse(payload);
          const usage = parseUsage(chunk?.usage);
          if (usage) options.onUsage?.(usage);
          const delta = chunk?.choices?.[0]?.delta;
          const text =
            typeof delta?.content === "string"
              ? delta.content
              : Array.isArray(delta?.content)
                ? delta.content.map((part: { text?: string }) => part.text ?? "").join("")
                : "";
          if (text) yield text;
        } catch {
          // Ignore keep-alive comments or malformed chunks.
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}
