-- Edited by hand: drizzle-kit omits the SRID, so location is declared as geometry(point, 4326)
-- (WGS 84, GPS latitude/longitude). Distance queries depend on it.
CREATE TYPE "public"."body_type" AS ENUM('slim', 'athletic', 'average', 'curvy', 'a_few_extra_kg', 'prefer_not_to_say');--> statement-breakpoint
CREATE TYPE "public"."consent_kind" AS ENUM('sensitive_values');--> statement-breakpoint
CREATE TYPE "public"."drinking" AS ENUM('never', 'socially', 'often', 'prefer_not_to_say');--> statement-breakpoint
CREATE TYPE "public"."gender" AS ENUM('woman', 'man', 'nonbinary');--> statement-breakpoint
CREATE TYPE "public"."kids" AS ENUM('wants', 'open', 'doesnt_want', 'has_kids', 'prefer_not_to_say');--> statement-breakpoint
CREATE TYPE "public"."politics" AS ENUM('liberal', 'moderate', 'conservative', 'not_political', 'other', 'prefer_not_to_say');--> statement-breakpoint
CREATE TYPE "public"."religion" AS ENUM('christian', 'muslim', 'hindu', 'buddhist', 'jewish', 'sikh', 'spiritual', 'not_religious', 'other', 'prefer_not_to_say');--> statement-breakpoint
CREATE TYPE "public"."smoking" AS ENUM('never', 'sometimes', 'regularly', 'prefer_not_to_say');--> statement-breakpoint
CREATE TABLE "consents" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"kind" "consent_kind" NOT NULL,
	"granted" boolean NOT NULL,
	"policy_version" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "interests" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"label" text NOT NULL,
	"category" text NOT NULL,
	CONSTRAINT "interests_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "profile_interests" (
	"user_id" text NOT NULL,
	"interest_id" integer NOT NULL,
	CONSTRAINT "profile_interests_user_id_interest_id_pk" PRIMARY KEY("user_id","interest_id")
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"user_id" text PRIMARY KEY NOT NULL,
	"first_name" text NOT NULL,
	"birthdate" date NOT NULL,
	"gender" "gender" NOT NULL,
	"interested_in" "gender"[] NOT NULL,
	"personality" smallint,
	"drinking" "drinking",
	"smoking" "smoking",
	"kids" "kids",
	"body_type" "body_type",
	"height_cm" smallint,
	"religion" "religion",
	"politics" "politics",
	"show_values_on_profile" boolean DEFAULT false NOT NULL,
	"location" geometry(point, 4326),
	"location_updated_at" timestamp with time zone,
	"lifestyle_completed_at" timestamp with time zone,
	"onboarding_completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profiles_personality_range" CHECK ("profiles"."personality" between 0 and 100),
	CONSTRAINT "profiles_height_range" CHECK ("profiles"."height_cm" between 120 and 230),
	CONSTRAINT "profiles_interested_in_not_empty" CHECK (cardinality("profiles"."interested_in") > 0)
);
--> statement-breakpoint
ALTER TABLE "consents" ADD CONSTRAINT "consents_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_interests" ADD CONSTRAINT "profile_interests_user_id_profiles_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_interests" ADD CONSTRAINT "profile_interests_interest_id_interests_id_fk" FOREIGN KEY ("interest_id") REFERENCES "public"."interests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "consents_user_id_kind_created_at_index" ON "consents" USING btree ("user_id","kind","created_at");--> statement-breakpoint
CREATE INDEX "profile_interests_interest_id_index" ON "profile_interests" USING btree ("interest_id");--> statement-breakpoint
CREATE INDEX "profiles_location_index" ON "profiles" USING gist ("location");