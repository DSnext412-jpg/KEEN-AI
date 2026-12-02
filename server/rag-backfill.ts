import "dotenv/config";
import { isNull, ne, or } from "drizzle-orm";
import { artifacts, conversations, getDb } from "./db.js";
import { ingestArtifact, ingestConversation } from "./rag.js";

/**
 * Backfills the vector store.
 *
 *   npm run rag:backfill                 # pending/failed artifacts + all conversations
 *   npm run rag:backfill -- --force      # re-embed everything from scratch
 *   npm run rag:backfill -- --no-conversations
 *   npm run rag:backfill -- --limit=50
 *
 * Safe to run repeatedly: unchanged chunks are skipped.
 */

const args = new Set(process.argv.slice(2));
const force = args.has("--force");
const indexConversations = !args.has("--no-conversations");
const limitArg = process.argv.find((arg) => arg.startsWith("--limit="));
const limit = limitArg ? Math.max(1, Number(limitArg.split("=")[1]) || 0) : 0;
const delayMs = Math.max(0, Number(process.env.RAG_BACKFILL_DELAY || 200));

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const db = getDb();
  const summary = {
    artifacts: 0,
    artifactChunks: 0,
    artifactEmbedded: 0,
    artifactSkipped: 0,
    artifactFailed: 0,
    conversations: 0,
    conversationChunks: 0,
    conversationEmbedded: 0,
    conversationSkipped: 0,
    conversationFailed: 0,
  };

  const artifactQuery = db
    .select()
    .from(artifacts)
    .where(
      force
        ? undefined
        : or(ne(artifacts.embeddingStatus, "ready"), isNull(artifacts.contentHash)),
    )
    .$dynamic();
  const artifactsToIndex = limit ? await artifactQuery.limit(limit) : await artifactQuery;

  console.log(`[rag:backfill] artifacts: ${artifactsToIndex.length}${force ? " (force)" : ""}`);

  for (const artifact of artifactsToIndex) {
    summary.artifacts += 1;
    try {
      const result = await ingestArtifact(
        {
          id: artifact.id,
          userId: artifact.userId,
          title: artifact.title,
          kind: artifact.kind,
          content: artifact.content,
        },
        { force },
      );
      summary.artifactChunks += result.chunks;
      summary.artifactEmbedded += result.embedded;
      if (result.skipped) summary.artifactSkipped += 1;
      process.stdout.write(
        `  artifact ${artifact.id} "${artifact.title.slice(0, 40)}" → ${
          result.skipped ? "skipped" : `${result.embedded}/${result.chunks} embedded`
        }\n`,
      );
    } catch (err) {
      summary.artifactFailed += 1;
      console.error(`  artifact ${artifact.id} failed:`, err instanceof Error ? err.message : err);
    }
    if (delayMs) await sleep(delayMs);
  }

  if (indexConversations) {
    const conversationQuery = db.select().from(conversations).$dynamic();
    const conversationRows = limit
      ? await conversationQuery.limit(limit)
      : await conversationQuery;

    console.log(`[rag:backfill] conversations: ${conversationRows.length}`);

    for (const conversation of conversationRows) {
      summary.conversations += 1;
      try {
        const result = await ingestConversation(conversation.userId, conversation.id);
        summary.conversationChunks += result.chunks;
        summary.conversationEmbedded += result.embedded;
        if (result.skipped) summary.conversationSkipped += 1;
        process.stdout.write(
          `  conversation ${conversation.id} → ${result.chunks} chunks, ${result.embedded} embedded\n`,
        );
      } catch (err) {
        summary.conversationFailed += 1;
        console.error(
          `  conversation ${conversation.id} failed:`,
          err instanceof Error ? err.message : err,
        );
      }
      if (delayMs) await sleep(delayMs);
    }
  }

  console.log("[rag:backfill] summary:", summary);
  process.exit(summary.artifactFailed + summary.conversationFailed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("[rag:backfill] fatal:", err);
  process.exit(1);
});
