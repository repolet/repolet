-- Record when a delivery becomes terminal so dead-letter retention is measured
-- from the terminal transition rather than the original webhook receipt time.
UPDATE octoforge_deliveries
SET processed_at = NOW()
WHERE status = 'dead' AND processed_at IS NULL;
