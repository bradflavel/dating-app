CREATE TYPE "public"."close_reason" AS ENUM('polite', 'timeout');--> statement-breakpoint
CREATE TABLE "busy_extensions" (
	"user_a" text NOT NULL,
	"user_b" text NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "busy_extensions_user_a_user_b_user_id_pk" PRIMARY KEY("user_a","user_b","user_id"),
	CONSTRAINT "busy_extensions_ordered_pair" CHECK ("busy_extensions"."user_a" < "busy_extensions"."user_b"),
	CONSTRAINT "busy_extensions_user_in_pair" CHECK ("busy_extensions"."user_id" in ("busy_extensions"."user_a", "busy_extensions"."user_b"))
);
--> statement-breakpoint
CREATE TABLE "closures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_a" text NOT NULL,
	"user_b" text NOT NULL,
	"closed_by" text NOT NULL,
	"reason" "close_reason" NOT NULL,
	"message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"seen_by_a" boolean DEFAULT false NOT NULL,
	"seen_by_b" boolean DEFAULT false NOT NULL,
	CONSTRAINT "closures_ordered_pair" CHECK ("closures"."user_a" < "closures"."user_b"),
	CONSTRAINT "closures_closer_in_pair" CHECK ("closures"."closed_by" in ("closures"."user_a", "closures"."user_b"))
);
--> statement-breakpoint
ALTER TABLE "busy_extensions" ADD CONSTRAINT "busy_extensions_user_a_profiles_user_id_fk" FOREIGN KEY ("user_a") REFERENCES "public"."profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "busy_extensions" ADD CONSTRAINT "busy_extensions_user_b_profiles_user_id_fk" FOREIGN KEY ("user_b") REFERENCES "public"."profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "busy_extensions" ADD CONSTRAINT "busy_extensions_user_id_profiles_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "closures" ADD CONSTRAINT "closures_user_a_profiles_user_id_fk" FOREIGN KEY ("user_a") REFERENCES "public"."profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "closures" ADD CONSTRAINT "closures_user_b_profiles_user_id_fk" FOREIGN KEY ("user_b") REFERENCES "public"."profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "closures" ADD CONSTRAINT "closures_closed_by_profiles_user_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "closures_user_a_idx" ON "closures" USING btree ("user_a","created_at");--> statement-breakpoint
CREATE INDEX "closures_user_b_idx" ON "closures" USING btree ("user_b","created_at");