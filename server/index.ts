import "dotenv/config";
import express from "express";
import type { ErrorRequestHandler, Response } from "express";
import cors from "cors";
import multer from "multer";
import rateLimit from "express-rate-limit";
import path from "path";
import { fileURLToPath } from "url";
import { and, eq, sql, desc, type SQL } from "drizzle-orm";
import { getDb, conversations, messages, userProfiles, artifacts, uploads } from "./db.js";
import { requireAuth } from "./auth.js";
import { streamChatCompletion, type ChatMessage, type TokenUsage } from "./nvidia.js";
import { renderTextPdf } from "./pdf.js";
import {
  buildRagSystemPrompt,
  deleteChunksForSource,
  ingestArtifact,
  publicSources,
  retrieve,
  scheduleConversationIndex,
} from "./rag.js";
import {
  ALLOWED_UPLOAD_EXTENSIONS,
  MAX_UPLOAD_BYTES,
  extractDocument,
  isAllowedUpload,
} from "./uploads.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distPath = path.resolve(__dirname, "..", "dist");

const app = express();

// Behind a reverse proxy (Render, Fly, nginx, ...) set TRUST_PROXY=1 so the
// rate limiter sees the real client IP instead of the proxy's.
if (process.env.TRUST_PROXY === "1" || process.env.TRUST_PROXY === "true") {
  app.set("trust proxy", 1);
}

// Only the configured app origins may call the API from a browser. Requests
// without an Origin header (same-origin, curl, server-to-server) are allowed.
const allowedOrigins = (process.env.CORS_ORIGIN ??
  "http://localhost:5173,http://127.0.0.1:5173,https://keenai.vercel.app")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
  }),
);
app.use(express.json({ limit: "1mb" }));

// Document uploads are held in memory just long enough to extract their text.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
});

const port = Number(process.env.PORT || 8080);

/** Logs the real error server-side and returns a generic message to the client. */
function sendServerError(res: Response, err: unknown, context: string): void {
  console.error(`[api] ${context}:`, err);
  res.status(500).json({ error: "Internal server error" });
}

const ARTIFACT_KINDS = ["note", "code", "pdf"] as const;
type ArtifactKind = (typeof ARTIFACT_KINDS)[number];

function isArtifactKind(value: unknown): value is ArtifactKind {
  return typeof value === "string" && (ARTIFACT_KINDS as readonly string[]).includes(value);
}

const CODE_EXTENSIONS: Record<string, string> = {
  typescript: "ts",
  javascript: "js",
  python: "py",
  java: "java",
  c: "c",
  cpp: "cpp",
  csharp: "cs",
  go: "go",
  rust: "rs",
  html: "html",
  css: "css",
  json: "json",
  sql: "sql",
  bash: "sh",
  shell: "sh",
  markdown: "md",
  text: "txt",
};

function codeExtension(language?: string | null): string {
  if (!language) return "txt";
  return CODE_EXTENSIONS[language.toLowerCase()] ?? "txt";
}

function safeFilename(title: string, ext: string): string {
  const base =
    title
      .replace(/[^a-zA-Z0-9-_ ]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .slice(0, 80) || "artifact";
  return `${base}.${ext}`;
}

const MAX_AVATAR_BYTES = 500 * 1024;
const AVATAR_DATA_URL = /^data:image\/(png|jpe?g|webp|gif);base64,/i;

/**
 * Avatars arrive as data URLs from the uploader. Validate the image type and
 * the decoded size so the 500 KB limit cannot be bypassed by calling the API.
 */
function validateAvatarUrl(
  value: unknown,
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (value === undefined || value === null || value === "") return { ok: true, value: null };
  if (typeof value !== "string") return { ok: false, error: "Invalid avatar" };

  // Keep accepting existing external URLs for backwards compatibility.
  if (/^https?:\/\//i.test(value)) {
    if (value.length > 2048) return { ok: false, error: "Avatar URL is too long" };
    return { ok: true, value };
  }

  if (!AVATAR_DATA_URL.test(value)) {
    return { ok: false, error: "Avatar must be a PNG, JPEG, WebP or GIF image" };
  }

  const base64 = value.slice(value.indexOf(",") + 1);
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  const bytes = Math.floor((base64.length * 3) / 4) - padding;
  if (bytes > MAX_AVATAR_BYTES) {
    return { ok: false, error: "Avatar must be 500 KB or smaller" };
  }
  return { ok: true, value };
}

// Broad limiter for every API route.
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many requests. Please try again later." },
});

// Tighter limiter for the paid AI endpoint, keyed per authenticated user.
const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => req.userId ?? "anonymous",
  message: { error: "Too many messages. Please slow down." },
});

// Embedding/search calls cost money too; keep them per-user and modest.
const ragLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => req.userId ?? "anonymous",
  message: { error: "Too many knowledge searches. Please slow down." },
});

// Document ingestion is heavier than a normal request.
const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => req.userId ?? "anonymous",
  message: { error: "Too many uploads. Please try again later." },
});

// Health check stays outside the limiter so uptime monitors are never throttled.
app.get("/api/healthz", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/api", globalLimiter);

// Conversations (all routes below require a valid Supabase session)
app.get("/api/ai/conversations", requireAuth, async (req, res) => {
  try {
    const result = await getDb()
      .select()
      .from(conversations)
      .where(eq(conversations.userId, req.userId!))
      .orderBy(desc(conversations.createdAt));
    res.json(result);
  } catch (err) {
    sendServerError(res, err, "list conversations");
  }
});

app.post("/api/ai/conversations", requireAuth, async (req, res) => {
  try {
    const rawTitle = req.body?.title;
    const title =
      typeof rawTitle === "string" && rawTitle.trim()
        ? rawTitle.trim().slice(0, 200)
        : "New Conversation";
    const [result] = await getDb()
      .insert(conversations)
      .values({ title, userId: req.userId! })
      .returning();
    res.status(201).json(result);
  } catch (err) {
    sendServerError(res, err, "create conversation");
  }
});

// Toggle retrieval augmentation ("Use my data") for a conversation.
app.put("/api/ai/conversations/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: "Invalid conversation id" });
    }

    const { useRag } = req.body ?? {};
    if (typeof useRag !== "boolean") {
      return res.status(400).json({ error: "useRag must be a boolean" });
    }

    const [row] = await getDb()
      .update(conversations)
      .set({ useRag })
      .where(
        and(eq(conversations.id, id), eq(conversations.userId, req.userId!)),
      )
      .returning();

    if (!row) return res.status(404).json({ error: "Conversation not found" });
    res.json(row);
  } catch (err) {
    sendServerError(res, err, "update conversation");
  }
});

app.get("/api/ai/conversations/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid conversation id" });

    const [conv] = await getDb()
      .select()
      .from(conversations)
      .where(and(eq(conversations.id, id), eq(conversations.userId, req.userId!)));
    if (!conv) return res.status(404).json({ error: "Conversation not found" });

    const msgs = await getDb()
      .select()
      .from(messages)
      .where(eq(messages.conversationId, id))
      .orderBy(messages.createdAt);
    res.json({ ...conv, messages: msgs });
  } catch (err) {
    sendServerError(res, err, "get conversation");
  }
});

app.delete("/api/ai/conversations/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid conversation id" });

    await getDb()
      .delete(conversations)
      .where(and(eq(conversations.id, id), eq(conversations.userId, req.userId!)));
    await deleteChunksForSource(req.userId!, "conversation", id).catch((err) =>
      console.error("[api] conversation chunk cleanup:", err),
    );
    res.status(204).end();
  } catch (err) {
    sendServerError(res, err, "delete conversation");
  }
});

// Messages
app.get("/api/ai/conversations/:id/messages", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid conversation id" });

    const [conv] = await getDb()
      .select({ id: conversations.id })
      .from(conversations)
      .where(and(eq(conversations.id, id), eq(conversations.userId, req.userId!)));
    if (!conv) return res.status(404).json({ error: "Conversation not found" });

    const msgs = await getDb()
      .select()
      .from(messages)
      .where(eq(messages.conversationId, id))
      .orderBy(messages.createdAt);
    res.json(msgs);
  } catch (err) {
    sendServerError(res, err, "list messages");
  }
});

app.post(
  "/api/ai/conversations/:id/messages",
  requireAuth,
  chatLimiter,
  async (req, res) => {
    try {
      const conversationId = Number(req.params.id);
      if (!Number.isInteger(conversationId)) {
        return res.status(400).json({ error: "Invalid conversation id" });
      }
      const { content } = req.body;
      if (typeof content !== "string" || !content.trim()) {
        return res.status(400).json({ error: "content is required" });
      }
      if (content.length > 16000) {
        return res.status(400).json({ error: "Message is too long (max 16,000 characters)" });
      }

      const [conv] = await getDb()
        .select()
        .from(conversations)
        .where(and(eq(conversations.id, conversationId), eq(conversations.userId, req.userId!)));
      if (!conv) return res.status(404).json({ error: "Conversation not found" });

      await getDb().insert(messages).values({ conversationId, role: "user", content });

      // Retrieval augmentation. A failure here must never block the chat; it
      // simply falls back to an un-augmented answer.
      const ragSources = conv.useRag
        ? await retrieve(req.userId!, content).catch((err) => {
            console.error("[api] rag retrieval:", err);
            return [];
          })
        : [];

      const history = await getDb()
        .select()
        .from(messages)
        .where(eq(messages.conversationId, conversationId))
        .orderBy(messages.createdAt);

      if (history.length === 1) {
        const title = content.length > 50 ? content.slice(0, 50) + "..." : content;
        await getDb()
          .update(conversations)
          .set({ title })
          .where(and(eq(conversations.id, conversationId), eq(conversations.userId, req.userId!)));
      }

      res.status(200).set({
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      });
      res.flushHeaders?.();

      if (ragSources.length > 0) {
        res.write(
          `data: ${JSON.stringify({ sources: publicSources(ragSources) })}\n\n`,
        );
      }

      const controller = new AbortController();
      res.on("close", () => controller.abort());

      const chatMessages: ChatMessage[] = [
        {
          role: "system",
          content: buildRagSystemPrompt(ragSources),
        },
        ...history.slice(-20).map((m) => ({
          role: m.role === "assistant" ? ("assistant" as const) : ("user" as const),
          content: m.content,
        })),
      ];

      let fullResponse = "";
      const usages: TokenUsage[] = [];
      try {
        for await (const text of streamChatCompletion(chatMessages, {
          signal: controller.signal,
          onUsage: (value) => {
            usages.push(value);
          },
        })) {
          fullResponse += text;
          res.write(`data: ${JSON.stringify({ content: text })}\n\n`);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        throw err;
      }

      const usage = usages.at(-1) ?? null;
      await getDb()
        .insert(messages)
        .values({
          conversationId,
          role: "assistant",
          content: fullResponse,
          promptTokens: usage?.promptTokens ?? null,
          completionTokens: usage?.completionTokens ?? null,
          totalTokens: usage?.totalTokens ?? null,
          sources: ragSources.length > 0 ? publicSources(ragSources) : null,
        });
      res.write(`data: ${JSON.stringify({ done: true, usage })}\n\n`);
      res.end();

      // Index the conversation in the background so later questions can
      // retrieve this exchange without delaying the stream.
      scheduleConversationIndex(req.userId!, conversationId);
    } catch (err) {
      console.error("[api] chat stream:", err);
      if (!res.headersSent) {
        res.status(500).json({ error: "Internal server error" });
        return;
      }
      res.write(
        `data: ${JSON.stringify({ error: "The AI service is temporarily unavailable." })}\n\n`,
      );
      res.end();
    }
  },
);

// Data library: notes, code snippets and PDFs
app.get("/api/artifacts", requireAuth, async (req, res) => {
  try {
    const kind = typeof req.query.kind === "string" ? req.query.kind : undefined;
    const where =
      kind && isArtifactKind(kind)
        ? and(eq(artifacts.userId, req.userId!), eq(artifacts.kind, kind))
        : eq(artifacts.userId, req.userId!);
    const rows = await getDb()
      .select()
      .from(artifacts)
      .where(where)
      .orderBy(desc(artifacts.updatedAt));
    res.json(rows);
  } catch (err) {
    sendServerError(res, err, "list artifacts");
  }
});

app.post("/api/artifacts", requireAuth, async (req, res) => {
  try {
    const { kind, title, content, language } = req.body ?? {};
    if (!isArtifactKind(kind)) {
      return res.status(400).json({ error: "Invalid kind" });
    }
    const cleanTitle =
      typeof title === "string" && title.trim() ? title.trim().slice(0, 200) : "Untitled";
    const cleanContent = typeof content === "string" ? content : "";
    const cleanLanguage =
      typeof language === "string" && language.trim() ? language.trim().slice(0, 40) : null;

    const [row] = await getDb()
      .insert(artifacts)
      .values({
        userId: req.userId!,
        kind,
        title: cleanTitle,
        content: cleanContent,
        language: cleanLanguage,
      })
      .returning();

    await ingestArtifact({
      id: row.id,
      userId: req.userId!,
      title: row.title,
      kind: row.kind,
      content: row.content,
    }).catch((err) => console.error("[api] artifact indexing:", err));

    const [fresh] = await getDb()
      .select()
      .from(artifacts)
      .where(and(eq(artifacts.id, row.id), eq(artifacts.userId, req.userId!)));

    res.status(201).json(fresh ?? row);
  } catch (err) {
    sendServerError(res, err, "create artifact");
  }
});

app.get("/api/artifacts/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid artifact id" });
    const [row] = await getDb()
      .select()
      .from(artifacts)
      .where(and(eq(artifacts.id, id), eq(artifacts.userId, req.userId!)));
    if (!row) return res.status(404).json({ error: "Artifact not found" });
    res.json(row);
  } catch (err) {
    sendServerError(res, err, "get artifact");
  }
});

app.put("/api/artifacts/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid artifact id" });

    const { kind, title, content, language } = req.body ?? {};
    const updates: {
      updatedAt: SQL;
      kind?: ArtifactKind;
      title?: string;
      content?: string;
      language?: string | null;
    } = { updatedAt: sql`now()` };

    if (kind !== undefined) {
      if (!isArtifactKind(kind)) return res.status(400).json({ error: "Invalid kind" });
      updates.kind = kind;
    }
    if (typeof title === "string") updates.title = title.trim().slice(0, 200) || "Untitled";
    if (typeof content === "string") updates.content = content;
    if (typeof language === "string") updates.language = language.trim().slice(0, 40) || null;

    const [row] = await getDb()
      .update(artifacts)
      .set(updates)
      .where(and(eq(artifacts.id, id), eq(artifacts.userId, req.userId!)))
      .returning();
    if (!row) return res.status(404).json({ error: "Artifact not found" });

    await ingestArtifact({
      id: row.id,
      userId: req.userId!,
      title: row.title,
      kind: row.kind,
      content: row.content,
      embeddingStatus: row.embeddingStatus,
      contentHash: row.contentHash,
    }).catch((err) => console.error("[api] artifact reindexing:", err));

    const [fresh] = await getDb()
      .select()
      .from(artifacts)
      .where(and(eq(artifacts.id, row.id), eq(artifacts.userId, req.userId!)));

    res.json(fresh ?? row);
  } catch (err) {
    sendServerError(res, err, "update artifact");
  }
});

app.delete("/api/artifacts/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid artifact id" });
    await getDb()
      .delete(artifacts)
      .where(and(eq(artifacts.id, id), eq(artifacts.userId, req.userId!)));
    await deleteChunksForSource(req.userId!, "artifact", id).catch((err) =>
      console.error("[api] artifact chunk cleanup:", err),
    );
    res.status(204).end();
  } catch (err) {
    sendServerError(res, err, "delete artifact");
  }
});

// Force a re-chunk and re-embed for one artifact (Data page action).
app.post("/api/artifacts/:id/reindex", requireAuth, ragLimiter, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: "Invalid artifact id" });
    }

    const [row] = await getDb()
      .select()
      .from(artifacts)
      .where(and(eq(artifacts.id, id), eq(artifacts.userId, req.userId!)));
    if (!row) return res.status(404).json({ error: "Artifact not found" });

    const result = await ingestArtifact(
      {
        id: row.id,
        userId: req.userId!,
        title: row.title,
        kind: row.kind,
        content: row.content,
      },
      { force: true },
    );

    const [fresh] = await getDb()
      .select()
      .from(artifacts)
      .where(and(eq(artifacts.id, row.id), eq(artifacts.userId, req.userId!)));

    res.json({ artifact: fresh ?? row, indexed: result.chunks });
  } catch (err) {
    sendServerError(res, err, "reindex artifact");
  }
});

app.get("/api/artifacts/:id/download", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid artifact id" });

    const [row] = await getDb()
      .select()
      .from(artifacts)
      .where(and(eq(artifacts.id, id), eq(artifacts.userId, req.userId!)));
    if (!row) return res.status(404).json({ error: "Artifact not found" });

    // PDF artifacts always render as PDF; notes and code can opt in with
    // ?format=pdf to export without storing a second copy.
    if (row.kind === "pdf" || req.query.format === "pdf") {
      const bytes = await renderTextPdf(row.title, row.content);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${safeFilename(row.title, "pdf")}"`,
      );
      res.send(Buffer.from(bytes));
      return;
    }

    const ext = row.kind === "code" ? codeExtension(row.language) : "md";
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${safeFilename(row.title, ext)}"`,
    );
    res.send(row.content);
  } catch (err) {
    sendServerError(res, err, "download artifact");
  }
});

// Uploads: extract text from PDF/DOCX/TXT/MD, create an artifact and index it.
const uploadFields = [
  { name: "file", maxCount: 1 },
] as const;

app.get("/api/uploads", requireAuth, async (req, res) => {
  try {
    const rows = await getDb()
      .select({
        id: uploads.id,
        filename: uploads.filename,
        mimeType: uploads.mimeType,
        sizeBytes: uploads.sizeBytes,
        status: uploads.status,
        error: uploads.error,
        artifactId: uploads.artifactId,
        createdAt: uploads.createdAt,
      })
      .from(uploads)
      .where(eq(uploads.userId, req.userId!))
      .orderBy(desc(uploads.createdAt));
    res.json(rows);
  } catch (err) {
    sendServerError(res, err, "list uploads");
  }
});

app.post("/api/uploads", requireAuth, uploadLimiter, upload.fields(uploadFields), async (req, res) => {
  const files = req.files as Record<string, Express.Multer.File[]> | undefined;
  const file = files?.file?.[0];
  if (!file) {
    return res.status(400).json({
      error: `file is required (${ALLOWED_UPLOAD_EXTENSIONS.join(", ")})`,
    });
  }
  if (!isAllowedUpload(file.originalname)) {
    return res.status(400).json({
      error: `Unsupported file type. Allowed: ${ALLOWED_UPLOAD_EXTENSIONS.join(", ")}`,
    });
  }

  let uploadId: number | null = null;
  try {
    const [record] = await getDb()
      .insert(uploads)
      .values({
        userId: req.userId!,
        filename: file.originalname.slice(0, 255),
        mimeType: file.mimetype || "application/octet-stream",
        sizeBytes: file.size,
        data: file.buffer,
        status: "processing",
      })
      .returning();
    uploadId = record.id;

    const doc = await extractDocument(file.originalname, file.buffer);

    const [artifact] = await getDb()
      .insert(artifacts)
      .values({
        userId: req.userId!,
        kind: doc.artifactKind,
        title: doc.title,
        content: doc.text,
        sourceFilePath: file.originalname.slice(0, 255),
      })
      .returning();

    await ingestArtifact({
      id: artifact.id,
      userId: req.userId!,
      title: artifact.title,
      kind: artifact.kind,
      content: artifact.content,
    }).catch((err) => console.error("[api] upload indexing:", err));

    // The binary is no longer needed once the text has been extracted.
    await getDb()
      .update(uploads)
      .set({ status: "ready", artifactId: artifact.id, data: null, error: null })
      .where(and(eq(uploads.id, record.id), eq(uploads.userId, req.userId!)));

    const [freshArtifact] = await getDb()
      .select()
      .from(artifacts)
      .where(and(eq(artifacts.id, artifact.id), eq(artifacts.userId, req.userId!)));

    res.status(201).json({
      upload: {
        id: record.id,
        filename: record.filename,
        mimeType: record.mimeType,
        sizeBytes: record.sizeBytes,
        status: "ready",
        artifactId: artifact.id,
        createdAt: record.createdAt,
      },
      artifact: freshArtifact ?? artifact,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Upload failed";
    if (uploadId !== null) {
      await getDb()
        .update(uploads)
        .set({ status: "failed", error: message.slice(0, 500), data: null })
        .where(and(eq(uploads.id, uploadId), eq(uploads.userId, req.userId!)))
        .catch(() => undefined);
    }
    console.error("[api] upload:", err);
    res.status(422).json({ error: message });
  }
});

app.delete("/api/uploads/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid upload id" });

    const [row] = await getDb()
      .select()
      .from(uploads)
      .where(and(eq(uploads.id, id), eq(uploads.userId, req.userId!)));
    if (!row) return res.status(404).json({ error: "Upload not found" });

    if (row.artifactId) {
      await getDb()
        .delete(artifacts)
        .where(and(eq(artifacts.id, row.artifactId), eq(artifacts.userId, req.userId!)));
      await deleteChunksForSource(req.userId!, "artifact", row.artifactId).catch((err) =>
        console.error("[api] upload artifact cleanup:", err),
      );
    }

    await getDb()
      .delete(uploads)
      .where(and(eq(uploads.id, id), eq(uploads.userId, req.userId!)));
    res.status(204).end();
  } catch (err) {
    sendServerError(res, err, "delete upload");
  }
});

// User routes — the user is always derived from the verified token, never
// from a client-supplied userId.
app.get("/api/user/profile", requireAuth, async (req, res) => {
  try {
    const [profile] = await getDb()
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.userId, req.userId!));
    res.json(profile || null);
  } catch (err) {
    sendServerError(res, err, "get profile");
  }
});

app.put("/api/user/profile", requireAuth, async (req, res) => {
  try {
    const { displayName, avatarUrl, bio, theme } = req.body ?? {};

    if (displayName != null && (typeof displayName !== "string" || displayName.length > 80)) {
      return res.status(400).json({ error: "Display name must be 80 characters or fewer" });
    }
    if (bio != null && (typeof bio !== "string" || bio.length > 280)) {
      return res.status(400).json({ error: "Bio must be 280 characters or fewer" });
    }

    const avatar = validateAvatarUrl(avatarUrl);
    if (!avatar.ok) return res.status(400).json({ error: avatar.error });

    const nextTheme = theme === "light" || theme === "dark" || theme === "system" ? theme : "system";
    const cleanName = typeof displayName === "string" && displayName.trim() ? displayName.trim() : null;
    const cleanBio = typeof bio === "string" ? bio : null;

    const [profile] = await getDb()
      .insert(userProfiles)
      .values({
        userId: req.userId!,
        displayName: cleanName,
        avatarUrl: avatar.value,
        bio: cleanBio,
        theme: nextTheme,
      })
      .onConflictDoUpdate({
        target: userProfiles.userId,
        set: {
          displayName: cleanName,
          avatarUrl: avatar.value,
          bio: cleanBio,
          theme: nextTheme,
          updatedAt: sql`now()`,
        },
      })
      .returning();
    res.json(profile);
  } catch (err) {
    sendServerError(res, err, "update profile");
  }
});

app.get("/api/user/stats", requireAuth, async (req, res) => {
  try {
    const [convCount] = await getDb()
      .select({ count: sql<number>`count(*)` })
      .from(conversations)
      .where(eq(conversations.userId, req.userId!));
    const [msgCount] = await getDb()
      .select({ count: sql<number>`count(*)` })
      .from(messages)
      .innerJoin(conversations, eq(messages.conversationId, conversations.id))
      .where(eq(conversations.userId, req.userId!));
    const [tokenSum] = await getDb()
      .select({ total: sql<number>`coalesce(sum(${messages.totalTokens}), 0)` })
      .from(messages)
      .innerJoin(conversations, eq(messages.conversationId, conversations.id))
      .where(eq(conversations.userId, req.userId!));
    res.json({
      totalConversations: Number(convCount?.count || 0),
      totalMessages: Number(msgCount?.count || 0),
      totalTokens: Number(tokenSum?.total || 0),
    });
  } catch (err) {
    sendServerError(res, err, "get stats");
  }
});

// Daily token usage for the dashboard chart. Days are UTC, matching the
// `date_trunc` grouping below, and gaps are filled with zeroes.
app.get("/api/user/token-usage", requireAuth, async (req, res) => {
  try {
    const requested = Number(req.query.days);
    const days = Number.isInteger(requested) ? Math.min(Math.max(requested, 1), 30) : 7;

    const rows = await getDb()
      .select({
        day: sql<string>`to_char(date_trunc('day', ${messages.createdAt}), 'YYYY-MM-DD')`,
        tokens: sql<number>`coalesce(sum(${messages.totalTokens}), 0)`,
      })
      .from(messages)
      .innerJoin(conversations, eq(messages.conversationId, conversations.id))
      .where(
        and(
          eq(conversations.userId, req.userId!),
          sql`${messages.createdAt} >= date_trunc('day', now()) - (${days - 1} * interval '1 day')`,
        ),
      )
      .groupBy(sql`date_trunc('day', ${messages.createdAt})`)
      .orderBy(sql`date_trunc('day', ${messages.createdAt})`);

    const byDay = new Map(rows.map((row) => [row.day, Number(row.tokens || 0)]));
    const now = new Date();
    const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - (days - 1) * 86_400_000;

    res.json({
      days: Array.from({ length: days }, (_, index) => {
        const day = new Date(start + index * 86_400_000).toISOString().slice(0, 10);
        return { day, tokens: byDay.get(day) ?? 0 };
      }),
    });
  } catch (err) {
    sendServerError(res, err, "get token usage");
  }
});

// Knowledge search: retrieve snippets without starting a chat.
app.post("/api/rag/search", requireAuth, ragLimiter, async (req, res) => {
  try {
    const { query, k } = req.body ?? {};
    if (typeof query !== "string" || !query.trim()) {
      return res.status(400).json({ error: "query is required" });
    }

    const requested = typeof k === "number" && Number.isFinite(k) ? k : 8;
    const limit = Math.min(Math.max(Math.trunc(requested), 1), 20);
    const results = await retrieve(req.userId!, query.trim(), { k: limit });
    res.json({ results: publicSources(results) });
  } catch (err) {
    sendServerError(res, err, "rag search");
  }
});

// Serve static files in production
if (process.env.NODE_ENV === "production") {
  app.use(express.static(distPath));

  // SPA fallback
  app.get("/{*path}", (_req, res) => {
    res.sendFile(path.join(distPath, "index.html"));
  });
}

// Central error handler: translates multer limits into 400/413 instead of a
// generic 500, and never leaks stack traces to clients.
const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  if (err instanceof multer.MulterError) {
    const tooLarge = err.code === "LIMIT_FILE_SIZE";
    res.status(tooLarge ? 413 : 400).json({
      error: tooLarge
        ? `File too large (max ${Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} MB)`
        : err.message,
    });
    return;
  }
  console.error("[api] unhandled:", err);
  res.status(500).json({ error: "Internal server error" });
};
app.use(errorHandler);

app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});
