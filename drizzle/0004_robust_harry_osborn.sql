ALTER TABLE "posts" ADD COLUMN "first_comment_delay_minutes" integer;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "first_comment_at" timestamp;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "first_comment_id" text;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "first_comment_delete_after_minutes" integer;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "first_comment_delete_at" timestamp;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "first_comment_deleted_at" timestamp;--> statement-breakpoint
CREATE INDEX "posts_status_first_comment_idx" ON "posts" USING btree ("status","first_comment_at");--> statement-breakpoint
CREATE INDEX "posts_first_comment_delete_idx" ON "posts" USING btree ("first_comment_delete_at");