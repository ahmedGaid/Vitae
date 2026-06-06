CREATE TABLE "device_key" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"key_hash" text NOT NULL,
	"last_used_at" timestamp with time zone,
	"revoked" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "signal" ADD COLUMN "dedupe_key" text NOT NULL;--> statement-breakpoint
ALTER TABLE "device_key" ADD CONSTRAINT "device_key_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "device_key_hash_idx" ON "device_key" USING btree ("key_hash");--> statement-breakpoint
CREATE INDEX "device_key_user_idx" ON "device_key" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "signal" ADD CONSTRAINT "signal_user_dedupe_uq" UNIQUE("user_id","dedupe_key");