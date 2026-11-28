-- ADR 0031: filtering on religion or politics now needs your own answer to be shown.
-- Remove such filters from anyone who doesn't show theirs, and from their saved searches.
DELETE FROM "discovery_filters" f
USING "profiles" p
WHERE p."user_id" = f."user_id"
  AND f."field" IN ('religion', 'politics')
  AND NOT p."show_values_on_profile";
--> statement-breakpoint
UPDATE "saved_searches" s
SET "filters" = jsonb_set(s."filters", '{settings}', coalesce((
  SELECT jsonb_agg(x) FROM jsonb_array_elements(s."filters" -> 'settings') x
  WHERE x ->> 'field' NOT IN ('religion', 'politics')
), '[]'::jsonb))
FROM "profiles" p
WHERE p."user_id" = s."user_id" AND NOT p."show_values_on_profile";
