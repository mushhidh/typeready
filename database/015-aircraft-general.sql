INSERT INTO subjects (aircraft_id, name)
SELECT a.id, 'Aircraft general'
FROM aircraft_types a
WHERE a.code = 'ATR72-600'
  AND NOT EXISTS (
    SELECT 1 FROM subjects s
    WHERE s.aircraft_id = a.id AND lower(trim(s.name)) = 'aircraft general'
  )
ON CONFLICT (aircraft_id, name) DO NOTHING;
