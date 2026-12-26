ALTER TABLE requests
  ADD COLUMN IF NOT EXISTS assigned_operator_id INT REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_requests_user_created
  ON requests(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_operator_status
  ON requests(assigned_operator_id, status);

CREATE TABLE IF NOT EXISTS request_messages (
  id              BIGSERIAL PRIMARY KEY,
  request_id      INT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  sender_user_id  INT REFERENCES users(id) ON DELETE SET NULL,
  message         VARCHAR(2000) NOT NULL CHECK (length(trim(message)) BETWEEN 1 AND 2000),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_request_messages_thread
  ON request_messages(request_id, created_at, id);
