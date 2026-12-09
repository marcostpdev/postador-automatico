CREATE INDEX "posts_status_scheduled_idx" ON "posts" USING btree ("status","scheduled_at");--> statement-breakpoint
CREATE INDEX "posts_status_second_comment_idx" ON "posts" USING btree ("status","second_comment_at");--> statement-breakpoint
CREATE INDEX "posts_status_delete_idx" ON "posts" USING btree ("status","delete_at");