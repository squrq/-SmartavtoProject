CREATE TABLE IF NOT EXISTS user_avatars (
  user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  content_type TEXT NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  content BYTEA NOT NULL CHECK (octet_length(content) <= 5242880),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
