CREATE TYPE "public"."filter_field" AS ENUM('interests', 'personality', 'drinking', 'smoking', 'kids', 'body_type', 'religion', 'politics');--> statement-breakpoint
CREATE TABLE "discovery_filters" (
	"user_id" text NOT NULL,
	"field" "filter_field" NOT NULL,
	"values" text[] NOT NULL,
	"dealbreaker" boolean DEFAULT false NOT NULL,
	CONSTRAINT "discovery_filters_user_id_field_pk" PRIMARY KEY("user_id","field"),
	CONSTRAINT "discovery_filters_not_empty" CHECK (cardinality("discovery_filters"."values") > 0)
);
--> statement-breakpoint
ALTER TABLE "discovery_filters" ADD CONSTRAINT "discovery_filters_user_id_profiles_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("user_id") ON DELETE cascade ON UPDATE no action;