DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'repolet_delivery_id_length' AND conrelid = 'repolet_deliveries'::regclass) THEN
    ALTER TABLE repolet_deliveries ADD CONSTRAINT repolet_delivery_id_length
      CHECK (char_length(delivery_id) BETWEEN 1 AND 200);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'repolet_event_name_length' AND conrelid = 'repolet_deliveries'::regclass) THEN
    ALTER TABLE repolet_deliveries ADD CONSTRAINT repolet_event_name_length
      CHECK (char_length(event_name) BETWEEN 1 AND 200);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'repolet_installation_id_positive' AND conrelid = 'repolet_deliveries'::regclass) THEN
    ALTER TABLE repolet_deliveries ADD CONSTRAINT repolet_installation_id_positive
      CHECK (installation_id IS NULL OR installation_id > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'repolet_repository_id_positive' AND conrelid = 'repolet_deliveries'::regclass) THEN
    ALTER TABLE repolet_deliveries ADD CONSTRAINT repolet_repository_id_positive
      CHECK (repository_id IS NULL OR repository_id > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'repolet_processing_lease_consistency' AND conrelid = 'repolet_deliveries'::regclass) THEN
    ALTER TABLE repolet_deliveries ADD CONSTRAINT repolet_processing_lease_consistency
      CHECK ((status = 'processing' AND locked_by IS NOT NULL AND locked_until IS NOT NULL)
          OR (status <> 'processing' AND locked_by IS NULL AND locked_until IS NULL));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS repolet_deliveries_claim_idx
  ON repolet_deliveries (available_at, received_at, delivery_id)
  WHERE status IN ('pending', 'processing');

CREATE INDEX IF NOT EXISTS repolet_deliveries_terminal_idx
  ON repolet_deliveries (status, processed_at, received_at)
  WHERE status IN ('completed', 'dead');
