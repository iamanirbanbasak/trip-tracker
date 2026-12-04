-- When each member last opened the trip, so home opens the trip you were using,
-- not one someone else edited last. Plus the index invite claims look up by.

ALTER TABLE trip_members ADD COLUMN IF NOT EXISTS last_opened_at timestamptz;

CREATE INDEX IF NOT EXISTS trip_members_email ON trip_members (email);
