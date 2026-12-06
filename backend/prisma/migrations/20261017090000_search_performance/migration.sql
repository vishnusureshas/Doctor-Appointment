-- Search performance (guide §43.1): trigram indexes for fuzzy doctor search
-- and a generated full-text search vector.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_doctors_name_trgm ON doctors USING gin (full_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_doctors_clinic_trgm ON doctors USING gin (clinic_name gin_trgm_ops);

-- Full-text search vector (English) over name + bio.
ALTER TABLE doctors ADD COLUMN IF NOT EXISTS search_vector tsvector
  GENERATED ALWAYS AS (to_tsvector('english', coalesce(full_name,'') || ' ' || coalesce(bio,''))) STORED;

CREATE INDEX IF NOT EXISTS idx_doctors_fts ON doctors USING gin (search_vector);
