CREATE TABLE studio_prompter_checkins (
  rundown_id text PRIMARY KEY,
  checked_at timestamptz NOT NULL DEFAULT now()
);
