ALTER TABLE "profiles" ADD COLUMN "travel_city" text;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "travel_location" geometry(point);--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_travel_both_or_neither" CHECK (("profiles"."travel_city" is null) = ("profiles"."travel_location" is null));