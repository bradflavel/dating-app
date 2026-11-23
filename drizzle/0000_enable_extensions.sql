-- Extensions the app depends on (both supported on Neon):
-- postgis: distance queries for discovery (ADR 0005, ADR 0012)
-- pg_trgm: near-duplicate first-message detection (ADR 0014)
CREATE EXTENSION IF NOT EXISTS postgis;
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;
