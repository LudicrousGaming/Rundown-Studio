ALTER TABLE studio_members DROP CONSTRAINT studio_members_role_check;
ALTER TABLE studio_members ADD CONSTRAINT studio_members_role_check
  CHECK (role IN ('student','editor','producer','admin'));
