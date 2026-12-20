/*
# Space Explorer data tables (single-tenant, no auth)

1. New Tables
- `space_observations`: one row per real observation pulled from an official space-data API.
  - `id` (uuid, primary key, auto-generated)
  - `source` (text, not null) — e.g. 'nasa_apod', 'nasa_donki_flares', 'noaa_swpc_solar_wind', 'jpl_horizons_positions', 'nasa_gibs'
  - `source_title` (text) — human-readable title from the API (e.g. APOD picture title)
  - `observed_at` (timestamptz, not null) — when the observation/phenomenon actually happened
  - `value` (double precision) — main numeric value if the observation has one
  - `unit` (text) — unit of that value (e.g. 'km/s', 'J/m²', 'degrees')
  - `details` (jsonb) — the full parsed payload from the API, preserved as-is
  - `fetched_at` (timestamptz, not null, default now()) — when our system last pulled/updated this row
  - unique constraint on (`source`, `observed_at`, `source_title`) so refreshes UPDATE existing rows instead of duplicating them

2. Security
- Enable RLS on `space_observations`.
- Single-tenant app with no sign-in: policies target `anon, authenticated` and allow read/insert/update, because the data is intentionally public scientific data.
- Grants: SELECT, INSERT, UPDATE on `space_observations` to `anon`, `authenticated` (what the React dashboard and the fetch path use), and the same to `service_role` for the scheduled fetcher.

3. Important notes
- `details` keeps the raw API payload so nothing is lost or fabricated.
- The unique constraint is what makes "automatic refresh" safe: re-running the fetcher never creates duplicates.
*/

CREATE TABLE IF NOT EXISTS space_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL,
  source_title text,
  observed_at timestamptz NOT NULL,
  value double precision,
  unit text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS space_observations_source_observed_title_idx
  ON space_observations (source, observed_at, COALESCE(source_title, ''));

ALTER TABLE space_observations ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON space_observations TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "Public can read space observations" ON space_observations;
CREATE POLICY "Public can read space observations"
ON space_observations FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Public can insert space observations" ON space_observations;
CREATE POLICY "Public can insert space observations"
ON space_observations FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Public can update space observations" ON space_observations;
CREATE POLICY "Public can update space observations"
ON space_observations FOR UPDATE
TO anon, authenticated
USING (true)
WITH CHECK (true);
