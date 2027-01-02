-- The permissions the first answer needed, checked again before it is replayed.
ALTER TABLE idempotency ADD COLUMN permissions text[] NOT NULL DEFAULT '{}';
-- The body as it was sent: jsonb refuses a NUL character and reorders the keys.
ALTER TABLE idempotency ALTER COLUMN body TYPE text USING coalesce(body, 'null')::text;
