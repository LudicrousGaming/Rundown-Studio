CREATE TABLE studio_fact_checks (
  rundown_id text NOT NULL,
  story_id text NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  entries jsonb NOT NULL,
  PRIMARY KEY (rundown_id, story_id)
);
