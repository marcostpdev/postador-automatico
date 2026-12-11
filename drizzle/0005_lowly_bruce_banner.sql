ALTER TABLE "accounts" ADD COLUMN "token_expires_at" timestamp;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "token_never_expires" boolean DEFAULT false NOT NULL;