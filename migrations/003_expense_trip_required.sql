-- Every expense belongs to a trip. Fails while old expenses still lack one:
-- run scripts/migrate-legacy-trip.ts first, then migrate again.

ALTER TABLE expenses ALTER COLUMN trip_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS expenses_trip_spent ON expenses (trip_id, spent_at DESC);
