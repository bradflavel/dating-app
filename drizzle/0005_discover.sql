CREATE TABLE "app_rate_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "age_min" smallint DEFAULT 18 NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "age_max" smallint DEFAULT 100 NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "max_distance_km" smallint DEFAULT 50 NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "last_active_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "is_demo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_age_filter_range" CHECK ("profiles"."age_min" >= 18 and "profiles"."age_max" <= 100 and "profiles"."age_min" <= "profiles"."age_max");--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_distance_step" CHECK ("profiles"."max_distance_km" in (2, 5, 10, 25, 50, 100, 200));