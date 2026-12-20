CREATE TABLE IF NOT EXISTS octoforge_deliveries (
  delivery_id TEXT PRIMARY KEY,
  event_name TEXT NOT NULL,
  installation_id BIGINT NULL,
  repository_id BIGINT NULL,
  envelope JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'dead')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  received_at TIMESTAMPTZ NOT NULL,
  available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  locked_by TEXT NULL,
  locked_until TIMESTAMPTZ NULL,
  last_error TEXT NULL,
  processed_at TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS octoforge_deliveries_ready_idx
  ON octoforge_deliveries (available_at, received_at)
  WHERE status IN ('pending', 'processing');

CREATE INDEX IF NOT EXISTS octoforge_deliveries_installation_idx
  ON octoforge_deliveries (installation_id, received_at DESC);
