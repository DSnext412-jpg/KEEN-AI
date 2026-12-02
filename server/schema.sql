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
