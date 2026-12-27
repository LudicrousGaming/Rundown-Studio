CREATE TABLE studio_script_history (
  rundown_id text NOT NULL,
  story_id text NOT NULL,
  revision integer NOT NULL,
  script text NOT NULL,
  author text,
  saved_at timestamptz NOT NULL,
  PRIMARY KEY (rundown_id, story_id, revision)
);

-- Existing scripts have no reliable author or edit timestamp.
INSERT INTO studio_script_history
SELECT r->>'id', s->>'id', w.revision, s->>'script', NULL, now()
FROM studio_workspace w
CROSS JOIN LATERAL jsonb_array_elements(w.library->'rundowns') r
CROSS JOIN LATERAL jsonb_array_elements(r->'data'->'stories') s
WHERE s->>'script' IS NOT NULL;

CREATE FUNCTION record_script_changes() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO studio_script_history
  SELECT r->>'id', s->>'id', NEW.revision, s->>'script',
         COALESCE(m.display_name, 'Unnamed writer'), NEW.updated_at
  FROM jsonb_array_elements(NEW.library->'rundowns') r
  CROSS JOIN LATERAL jsonb_array_elements(r->'data'->'stories') s
  LEFT JOIN studio_members m ON m.id = NEW.updated_by
  LEFT JOIN (
    SELECT old_show->>'id' AS rundown_id, old_story->>'id' AS story_id,
           old_story->>'script' AS script
    FROM jsonb_array_elements(OLD.library->'rundowns') old_show
    CROSS JOIN LATERAL jsonb_array_elements(old_show->'data'->'stories') old_story
  ) previous ON previous.rundown_id = r->>'id' AND previous.story_id = s->>'id'
  WHERE previous.script IS DISTINCT FROM s->>'script';
  RETURN NEW;
END;
$$;

CREATE TRIGGER studio_script_changes AFTER UPDATE OF library ON studio_workspace
FOR EACH ROW EXECUTE FUNCTION record_script_changes();
