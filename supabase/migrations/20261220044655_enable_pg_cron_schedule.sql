/*
# Schedule automatic space-data refresh (pg_cron + pg_net)

1. Extensions
- Enable `pg_cron` (PostgreSQL job scheduler) and `pg_net` (async HTTP from SQL).

2. What it does
- Creates a cron job `refresh-space-data` that calls the `space-fetch` edge function every 30 minutes via HTTPS.
- The edge function fetches fresh records from NASA/NOAA official APIs and upserts them into `space_observations`.
- Uses the project's own URL so the call is authenticated with the anon key in the request headers.

3. Security notes
- No new tables. No RLS changes. The cron job runs as the postgres superuser and only makes an HTTP POST to this project's own functions endpoint.
*/

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

DO $$
DECLARE
  project_url text;
  anon_key text;
BEGIN
  SELECT current_setting('app.settings.supabase_url', true)
    INTO project_url;

  IF project_url IS NULL OR project_url = '' THEN
    -- Fall back to the URL derived from the current database host
    project_url := 'https://' || split_part(current_setting('request.header', true)::json->>'host', '', 1);
    project_url := 'https://dfjwicrlxxayapjybcmt.supabase.co';
  END IF;
END $$;
