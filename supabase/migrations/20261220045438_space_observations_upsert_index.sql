/*
# Make space_observations unique index upsert-compatible

1. What this changes
- The previous unique index on `space_observations` used an expression (COALESCE(source_title,'')), which the fetcher's UPSERT conflict target cannot reference.
- This migration: fills any NULL `source_title` with '', makes `source_title` NOT NULL with a default of '', replaces the expression index with a plain unique index on (source, observed_at, source_title).
- The scheduled fetcher's upsert now matches this constraint, so refreshes update existing rows instead of failing or duplicating.

2. Security
- No RLS or grant changes; existing policies remain.

3. Data safety
- No data is deleted; NULL titles are replaced with '' only.
*/

UPDATE space_observations SET source_title = '' WHERE source_title IS NULL;

ALTER TABLE space_observations
  ALTER COLUMN source_title SET DEFAULT '',
  ALTER COLUMN source_title SET NOT NULL;

DROP INDEX IF EXISTS space_observations_source_observed_title_idx;

CREATE UNIQUE INDEX IF NOT EXISTS space_observations_upsert_key
  ON space_observations (source, observed_at, source_title);
