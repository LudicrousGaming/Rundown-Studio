CREATE TABLE studio_workspace (
  id integer PRIMARY KEY CHECK (id = 1),
  revision integer NOT NULL DEFAULT 0,
  library jsonb NOT NULL DEFAULT '{"folders":[],"rundowns":[]}'::jsonb,
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO studio_workspace (id) VALUES (1);
