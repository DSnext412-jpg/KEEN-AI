CREATE TABLE IF NOT EXISTS conversations (
  id serial PRIMARY KEY,
  user_id text NOT NULL,
  title text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Migrate databases created before per-user scoping.
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS user_id text;
CREATE INDEX IF NOT EXISTS conversations_user_id_idx ON conversations (user_id);

CREATE TABLE IF NOT EXISTS messages (
  id serial PRIMARY KEY,
  conversation_id integer NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS messages_conversation_id_idx ON messages (conversation_id);

-- Token usage reported by the AI provider for assistant messages.
ALTER TABLE messages ADD COLUMN IF NOT EXISTS prompt_tokens integer;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS completion_tokens integer;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS total_tokens integer;

CREATE TABLE IF NOT EXISTS user_profiles (
  id serial PRIMARY KEY,
  user_id text NOT NULL UNIQUE,
  display_name text,
  avatar_url text,
  bio text,
  theme text NOT NULL DEFAULT 'system',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Data library: notes, code snippets and PDFs owned by a user.
CREATE TABLE IF NOT EXISTS artifacts (
  id serial PRIMARY KEY,
  user_id text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('note', 'code', 'pdf')),
  title text NOT NULL,
  content text NOT NULL DEFAULT '',
  language text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS artifacts_user_id_idx ON artifacts (user_id);

-- Defense in depth: the public Supabase REST API must never reach app data.
-- The Express server connects as the table owner and bypasses RLS, so the app
-- keeps working while the anon/publishable key is denied.
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE artifacts ENABLE ROW LEVEL SECURITY;

-- ===========================================================================
-- RAG: retrieval-augmented generation (pgvector)
-- ===========================================================================

-- Required for halfvec(2048) and HNSW cosine search.
CREATE EXTENSION IF NOT EXISTS vector;

-- Per-conversation opt-out for "Use my data".
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS use_rag boolean NOT NULL DEFAULT true;

-- Indexing state and source metadata for artifacts.
ALTER TABLE artifacts ADD COLUMN IF NOT EXISTS embedding_status text NOT NULL DEFAULT 'pending';
ALTER TABLE artifacts ADD COLUMN IF NOT EXISTS content_hash text;
ALTER TABLE artifacts ADD COLUMN IF NOT EXISTS source_file_path text;

-- Citations attached to assistant messages.
ALTER TABLE messages ADD COLUMN IF NOT EXISTS sources jsonb;

-- Unified vector store for artifacts, past chats and uploaded files.
-- The model nvidia/nemotron-3.5-embed-1b returns 2048 dimensions. pgvector's
-- HNSW index caps `vector` at 2,000 dims but supports `halfvec` up to 4,000.
CREATE TABLE IF NOT EXISTS knowledge_chunks (
  id bigserial PRIMARY KEY,
  user_id text NOT NULL,
  source_type text NOT NULL CHECK (source_type IN ('artifact', 'message', 'conversation', 'upload')),
  source_id integer NOT NULL,
  chunk_index integer NOT NULL,
  content text NOT NULL,
  content_hash text NOT NULL,
  token_count integer,
  metadata jsonb NOT NULL DEFAULT '{}',
  embedding halfvec(2048),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Old databases may already have the table without the generated column.
ALTER TABLE knowledge_chunks ADD COLUMN IF NOT EXISTS content_tsv tsvector
  GENERATED ALWAYS AS (to_tsvector('english', content)) STORED;

CREATE INDEX IF NOT EXISTS knowledge_chunks_user_idx ON knowledge_chunks (user_id);
CREATE INDEX IF NOT EXISTS knowledge_chunks_source_idx ON knowledge_chunks (source_type, source_id);
CREATE INDEX IF NOT EXISTS knowledge_chunks_hash_idx ON knowledge_chunks (content_hash);
CREATE INDEX IF NOT EXISTS knowledge_chunks_tsv_idx ON knowledge_chunks USING gin (content_tsv);
CREATE INDEX IF NOT EXISTS knowledge_chunks_embedding_idx
  ON knowledge_chunks USING hnsw (embedding halfvec_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- Uploaded PDF/DOCX files. The binary is kept in Postgres so no extra
-- infrastructure (Storage bucket + policies) is required; it is cleared after
-- text extraction succeeds.
CREATE TABLE IF NOT EXISTS uploads (
  id serial PRIMARY KEY,
  user_id text NOT NULL,
  artifact_id integer REFERENCES artifacts(id) ON DELETE CASCADE,
  filename text NOT NULL,
  mime_type text NOT NULL,
  size_bytes integer NOT NULL,
  data bytea,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'ready', 'failed')),
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS uploads_user_idx ON uploads (user_id);

ALTER TABLE knowledge_chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE uploads ENABLE ROW LEVEL SECURITY;
