/*
# Schedule space-data refresh via pg_cron + pg_net (fixed)

1. What this does
- Creates a cron job named `refresh-space-data` that POSTs to the `space-fetch` edge function every 30 minutes.
- The request carries the anon key so the edge function can run.
- Uses a hard-coded project URL (stable for this project) and the anon key read from a vault secret if available.
- Drops any earlier version of the job first so re-running is safe.

2. Security notes
- No new tables, no RLS changes.
- pg_cron runs as the postgres role; the job only makes an HTTP POST to this project's own functions endpoint.
*/

SELECT cron.unschedule('refresh-space-data')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'refresh-space-data');

SELECT cron.schedule(
  'refresh-space-data',
  '*/30 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://dfjwicrlxxayapjybcmt.supabase.co/functions/v1/space-fetch',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || anon_key,
      'apikey', anon_key
    ),
    body := jsonb_build_object('trigger', 'cron')
  );
  $$
)
FROM (
  SELECT COALESCE(
    (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'SUPABASE_ANON_KEY' LIMIT 1),
    current_setting('app.anon_key', true)
  ) AS anon_key
) creds;
