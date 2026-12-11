BEGIN;

DO $$
BEGIN
  PERFORM 1 FROM aircraft_types WHERE code IN ('ATR42-500', 'ATR42-600', 'ATR72-500') FOR UPDATE;
  IF EXISTS (
    SELECT 1 FROM aircraft_types a
    WHERE a.code IN ('ATR42-500', 'ATR42-600', 'ATR72-500') AND (
      EXISTS (SELECT 1 FROM study_goals WHERE aircraft_id = a.id) OR
      EXISTS (SELECT 1 FROM revision_preferences WHERE aircraft_id = a.id)
    )
  ) THEN
    RAISE EXCEPTION 'An aircraft being removed has learner settings. Preserve those records before removing it.';
  END IF;
END $$;

UPDATE aircraft_types SET name = 'ATR42/72-600' WHERE code = 'ATR72-600';
DELETE FROM aircraft_types WHERE code IN ('ATR42-500', 'ATR42-600', 'ATR72-500');

COMMIT;
