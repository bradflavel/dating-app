CREATE TYPE "public"."contact_kind" AS ENUM('instagram', 'whatsapp', 'telegram', 'snapchat', 'phone');--> statement-breakpoint
CREATE TABLE "contact_details" (
	"user_id" text NOT NULL,
	"kind" "contact_kind" NOT NULL,
	"value" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contact_details_user_id_kind_pk" PRIMARY KEY("user_id","kind"),
	CONSTRAINT "contact_details_value_length" CHECK (char_length("contact_details"."value") between 1 and 64)
);
--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "contact_kind" "contact_kind";--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "contact_value" text;--> statement-breakpoint
ALTER TABLE "contact_details" ADD CONSTRAINT "contact_details_user_id_profiles_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_contact_complete" CHECK (("messages"."contact_kind" is null) = ("messages"."contact_value" is null));