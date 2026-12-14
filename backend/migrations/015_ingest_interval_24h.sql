-- Default scheduled RSS pull: once per day (keeps hosted Supabase active without hourly pulls).
UPDATE app_settings
SET value = '1440', updated_at = NOW()
WHERE key = 'ingest_interval_minutes' AND value = '60';

INSERT INTO app_settings (key, value)
VALUES ('ingest_interval_minutes', '1440')
ON CONFLICT (key) DO NOTHING;