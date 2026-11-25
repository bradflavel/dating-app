CREATE TYPE "public"."discover_view" AS ENUM('list', 'grid', 'swipe');--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "discover_view" "discover_view" DEFAULT 'list' NOT NULL;