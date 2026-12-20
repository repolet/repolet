CREATE TABLE IF NOT EXISTS octoforge_schedules (
  schedule_id TEXT PRIMARY KEY,
  event_name TEXT NOT NULL,
  cron_expression TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  installation_id BIGINT NULL,
  repository_id BIGINT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  next_run_at TIMESTAMPTZ NOT NULL,
  last_run_at TIMESTAMPTZ NULL,
  locked_by TEXT NULL,
  locked_until TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS octoforge_schedules_due_idx
  ON octoforge_schedules (next_run_at, schedule_id)
  WHERE enabled = TRUE;
