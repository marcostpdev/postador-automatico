CREATE TABLE "link_clicks" (
	"id" serial PRIMARY KEY NOT NULL,
	"link_id" integer NOT NULL,
	"clicked_at" timestamp DEFAULT now() NOT NULL,
	"referrer" text,
	"user_agent" text
);
--> statement-breakpoint
CREATE TABLE "schedule_grids" (
	"id" serial PRIMARY KEY NOT NULL,
	"page_id" integer NOT NULL,
	"name" text NOT NULL,
	"timezone" text DEFAULT 'America/Sao_Paulo' NOT NULL,
	"slots" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "templates" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"message" text DEFAULT '' NOT NULL,
	"first_comment" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "auto_rules" ADD COLUMN "name" text;--> statement-breakpoint
ALTER TABLE "auto_rules" ADD COLUMN "listen_on" text DEFAULT 'comentario';--> statement-breakpoint
ALTER TABLE "auto_rules" ADD COLUMN "public_replies" text;--> statement-breakpoint
ALTER TABLE "auto_rules" ADD COLUMN "stage2_keywords" text;--> statement-breakpoint
ALTER TABLE "auto_rules" ADD COLUMN "stage2_button" text;--> statement-breakpoint
ALTER TABLE "auto_rules" ADD COLUMN "stage2_message" text;--> statement-breakpoint
ALTER TABLE "auto_rules" ADD COLUMN "track_clicks" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "auto_rules" ADD COLUMN "triggered_count" integer DEFAULT 0;--> statement-breakpoint
ALTER TABLE "auto_rules" ADD COLUMN "dms_sent_count" integer DEFAULT 0;--> statement-breakpoint
ALTER TABLE "auto_rules" ADD COLUMN "public_replies_count" integer DEFAULT 0;--> statement-breakpoint
ALTER TABLE "auto_rules" ADD COLUMN "dms_seen_count" integer DEFAULT 0;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "batch_id" text;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "delete_at" timestamp;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "deleted_at" timestamp;--> statement-breakpoint
ALTER TABLE "short_links" ADD COLUMN "tag" text;--> statement-breakpoint
ALTER TABLE "short_links" ADD COLUMN "expires_at" timestamp;