/*
# Store anon key in vault and use it in the cron job

1. What this does
- Creates a vault secret `space_fetch_anon_key` holding this project's anon key (public by design — the browser already ships it).
- Replaces the cron job `refresh-space-data` with one that reads the key from `vault.decrypted_secrets` at run time and POSTs to the `space-fetch` edge function every 30 minutes.

2. Security notes
- No new tables, no RLS changes.
- Vault keeps the key out of the cron definition text.
*/

SELECT vault.create_secret(
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRmandpY3JseHhheWFwanliY210Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc3MjM0ODUsImV4cCI6MjExMzI5OTQ4NX0.EMlxBFEpGMzMRo5WFPgS8t3l3pgGqGkgB3kZ9kSYUb4',
  'space_fetch_anon_key'
)
WHERE NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'space_fetch_anon_key');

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
      'Authorization', 'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'space_fetch_anon_key' LIMIT 1),
      'apikey', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'space_fetch_anon_key' LIMIT 1)
    ),
    body := jsonb_build_object('trigger', 'cron')
  );
  $$
);
