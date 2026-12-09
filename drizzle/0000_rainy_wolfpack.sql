CREATE TABLE "accounts" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"fb_user_id" text,
	"user_token" text,
	"long_token" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auto_rules" (
	"id" serial PRIMARY KEY NOT NULL,
	"page_id" integer,
	"keyword" text NOT NULL,
	"reply" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bio_links" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inbox_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"fb_id" text NOT NULL,
	"page_id" integer NOT NULL,
	"sender_name" text,
	"message" text,
	"received_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "inbox_items_fb_id_unique" UNIQUE("fb_id")
);
--> statement-breakpoint
CREATE TABLE "page_group_pages" (
	"group_id" integer NOT NULL,
	"page_id" integer NOT NULL,
	CONSTRAINT "page_group_pages_group_id_page_id_pk" PRIMARY KEY("group_id","page_id")
);
--> statement-breakpoint
CREATE TABLE "page_groups" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pages" (
	"id" serial PRIMARY KEY NOT NULL,
	"fb_page_id" text NOT NULL,
	"name" text NOT NULL,
	"category" text,
	"page_token" text,
	"account_id" integer,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "pages_fb_page_id_unique" UNIQUE("fb_page_id")
);
--> statement-breakpoint
CREATE TABLE "posts" (
	"id" serial PRIMARY KEY NOT NULL,
	"page_id" integer NOT NULL,
	"message" text DEFAULT '' NOT NULL,
	"link" text,
	"media_urls" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"post_type" text DEFAULT 'feed' NOT NULL,
	"scheduled_at" timestamp NOT NULL,
	"status" text DEFAULT 'agendado' NOT NULL,
	"fb_post_id" text,
	"error" text,
	"first_comment" text,
	"first_comment_image" text,
	"first_comment_done" boolean DEFAULT false NOT NULL,
	"second_comment" text,
	"second_comment_at" timestamp,
	"second_comment_done" boolean DEFAULT false NOT NULL,
	"repeat_every_days" integer,
	"repeat_until" timestamp,
	"delete_after_repeat" boolean DEFAULT false NOT NULL,
	"parent_id" integer,
	"published_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "short_links" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"url" text NOT NULL,
	"clicks" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "short_links_code_unique" UNIQUE("code")
);
