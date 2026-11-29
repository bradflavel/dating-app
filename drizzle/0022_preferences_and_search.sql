ALTER TABLE "profiles" ADD COLUMN "search_genders" "gender"[];--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "search_age_min" smallint;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "search_age_max" smallint;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "search_distance_km" smallint;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "respect_preferences" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_search_age_range" CHECK (("profiles"."search_age_min" is null) = ("profiles"."search_age_max" is null) and ("profiles"."search_age_min" is null or ("profiles"."search_age_min" >= 18 and "profiles"."search_age_max" <= 100 and "profiles"."search_age_min" <= "profiles"."search_age_max")));--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_search_distance_step" CHECK ("profiles"."search_distance_km" is null or "profiles"."search_distance_km" in (2, 5, 10, 25, 50, 100, 200));--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_search_genders_not_empty" CHECK ("profiles"."search_genders" is null or cardinality("profiles"."search_genders") > 0);