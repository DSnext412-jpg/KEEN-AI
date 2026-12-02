-- Username/password authentication. Existing Supabase user IDs are preserved
-- when an account is linked, so existing conversations and artifacts stay owned.
CREATE TABLE IF NOT EXISTS keen_accounts (
  user_id text PRIMARY KEY,
  username text NOT NULL UNIQUE,
  password_salt text NOT NULL,
  password_hash text NOT NULL,
  display_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS keen_auth_sessions (
  token_hash text PRIMARY KEY,
  user_id text NOT NULL REFERENCES keen_accounts(user_id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS keen_auth_sessions_user_id_idx ON keen_auth_sessions(user_id);
CREATE INDEX IF NOT EXISTS keen_auth_sessions_expires_at_idx ON keen_auth_sessions(expires_at);

CREATE TABLE IF NOT EXISTS conversations (
  id serial PRIMARY KEY,
  user_id text NOT NULL,
  title text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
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

ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE artifacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE keen_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE keen_auth_sessions ENABLE ROW LEVEL SECURITY;
