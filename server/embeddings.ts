import { getNvidiaConfig } from "./nvidia.js";

/** Model verified against the configured NVIDIA key (2048 dimensions). */
export const EMBEDDING_MODEL =
  process.env.NVIDIA_EMBED_MODEL || "nvidia/nemotron-3.5-embed-1b";

/** halfvec(2048) is the column type; keep this in sync with schema.sql. */
export const EMBEDDING_DIMENSIONS = 2048;

/** Number of texts sent per embeddings request. */
const BATCH_SIZE = Math.max(1, Number(process.env.NVIDIA_EMBED_BATCH || 32));

/** Total attempts per batch (1 try + 2 retries). */
const MAX_ATTEMPTS = 3;

export type EmbeddingInputType = "query" | "passage";

interface EmbeddingResponse {
  data?: Array<{ index?: number; embedding?: number[] }>;
  usage?: { prompt_tokens?: number; total_tokens?: number };
  error?: { message?: string };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 409 || status === 429 || status >= 500;
}

async function requestBatch(
  texts: string[],
  inputType: EmbeddingInputType,
): Promise<number[][]> {
  const { apiKey, baseUrl } = getNvidiaConfig();
  const url = `${baseUrl}/embeddings`;
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          model: EMBEDDING_MODEL,
          input: texts,
          input_type: inputType,
          encoding_format: "float",
        }),
        signal: AbortSignal.timeout(60_000),
      });

      if (!res.ok) {
        const detail = await res.text().catch(() => "");
        const error = new Error(
          `Embeddings request failed (${res.status} ${res.statusText})${
            detail ? `: ${detail.slice(0, 300)}` : ""
          }`,
        );
        if (attempt < MAX_ATTEMPTS && isRetryableStatus(res.status)) {
          lastError = error;
          await sleep(500 * 2 ** (attempt - 1));
          continue;
        }
        throw error;
      }

      const body = (await res.json()) as EmbeddingResponse;
      if (body.error?.message) {
        throw new Error(`Embeddings API error: ${body.error.message}`);
      }
      if (!Array.isArray(body.data) || body.data.length !== texts.length) {
        throw new Error(
          `Embeddings response mismatch: expected ${texts.length} vectors, got ${
            body.data?.length ?? 0
          }`,
        );
      }

      const vectors = body.data
        .slice()
        .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
        .map((entry, position) => {
          const vector = entry.embedding;
          if (!Array.isArray(vector) || vector.length !== EMBEDDING_DIMENSIONS) {
            throw new Error(
              `Embedding ${position} has ${vector?.length ?? 0} dimensions, expected ${EMBEDDING_DIMENSIONS}`,
            );
          }
          return vector.map((value) => Number(value));
        });

      return vectors;
    } catch (err) {
      lastError = err;
      if (attempt >= MAX_ATTEMPTS) break;
      // Network/timeout errors are retryable; validation errors were already
      // thrown above and will simply surface on the next attempt.
      await sleep(500 * 2 ** (attempt - 1));
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Embeddings request failed");
}

/**
 * Embeds one or more texts with NVIDIA NIM. Inputs are batched so ingestion
 * does not make one HTTP request per chunk. Empty strings are skipped and
 * replaced with a single space (the API rejects empty input).
 */
export async function embedTexts(
  texts: string[],
  inputType: EmbeddingInputType,
): Promise<number[][]> {
  if (texts.length === 0) return [];

  const cleaned = texts.map((text) =>
    typeof text === "string" && text.trim() ? text : " ",
  );

  const output: number[][] = [];
  for (let start = 0; start < cleaned.length; start += BATCH_SIZE) {
    const batch = cleaned.slice(start, start + BATCH_SIZE);
    const vectors = await requestBatch(batch, inputType);
    output.push(...vectors);
  }
  return output;
}

/** Embeds a single search query (input_type=query). */
export async function embedQuery(text: string): Promise<number[]> {
  const [vector] = await embedTexts([text], "query");
  if (!vector) throw new Error("Embeddings API returned no vector for the query");
  return vector;
}

/** Embeds one or more stored documents (input_type=passage). */
export async function embedPassages(texts: string[]): Promise<number[][]> {
  return embedTexts(texts, "passage");
}

/** Formats a vector for a `halfvec(2048)` parameter cast. */
export function toHalfvec(vector: number[]): string {
  return `[${vector.join(",")}]`;
}
