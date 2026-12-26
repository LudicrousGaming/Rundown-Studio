CREATE TABLE studio_members (
  id text PRIMARY KEY,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'student' CHECK (role IN ('student','admin'))
);
