-- Trips, their members, and a trip_id on expenses. Never drops or rewrites existing columns.

CREATE TABLE IF NOT EXISTS expenses (
  id text PRIMARY KEY,
  amount double precision NOT NULL,
  currency text NOT NULL,
  category text NOT NULL,
  paid_from text NOT NULL,
  logged_by text NOT NULL,
  note text NOT NULL DEFAULT '',
  spent_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS trips (
  id text PRIMARY KEY,
  owner_id text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  config jsonb NOT NULL,
  schema_version int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz
);

CREATE TABLE IF NOT EXISTS trip_members (
  trip_id text NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
  email text NOT NULL,
  user_id text,
  role text NOT NULL CHECK (role IN ('owner', 'member')),
  person_id text,
  PRIMARY KEY (trip_id, email)
);

CREATE INDEX IF NOT EXISTS trip_members_user ON trip_members (user_id);

ALTER TABLE expenses ADD COLUMN IF NOT EXISTS trip_id text REFERENCES trips (id) ON DELETE CASCADE;
