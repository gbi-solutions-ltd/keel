-- The permissions the first answer needed, checked again before it is replayed.
ALTER TABLE idempotency ADD COLUMN permissions text[] NOT NULL DEFAULT '{}';
