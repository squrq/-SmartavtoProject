CREATE TABLE IF NOT EXISTS car_photo_uploads (
  id BIGSERIAL PRIMARY KEY,
  content_type TEXT NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  content BYTEA NOT NULL CHECK (octet_length(content) <= 5242880),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS car_photo_uploads_created_at_idx
  ON car_photo_uploads (created_at);
