import { getDb } from "@/lib/db";
import { sql } from "drizzle-orm";
import { requireAuth } from "@/lib/auth";

// Cria as tabelas (idempotente). Rode uma vez após conectar o banco: POST /api/setup
const DDL = `
CREATE TABLE IF NOT EXISTS settings (key text PRIMARY KEY, value text NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS accounts (id serial PRIMARY KEY, name text NOT NULL, fb_user_id text, fb_picture_url text, user_token text, long_token text, created_at timestamp NOT NULL DEFAULT now());
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS fb_picture_url text;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS token_expires_at timestamp;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS token_never_expires boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS pages (id serial PRIMARY KEY, fb_page_id text NOT NULL UNIQUE, name text NOT NULL, category text, page_token text, account_id integer, active boolean NOT NULL DEFAULT true, created_at timestamp NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS page_groups (id serial PRIMARY KEY, name text NOT NULL, created_at timestamp NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS page_group_pages (group_id integer NOT NULL, page_id integer NOT NULL, PRIMARY KEY (group_id, page_id));
CREATE TABLE IF NOT EXISTS posts (id serial PRIMARY KEY, page_id integer NOT NULL, message text NOT NULL DEFAULT '', link text, media_urls jsonb NOT NULL DEFAULT '[]', post_type text NOT NULL DEFAULT 'feed', scheduled_at timestamp NOT NULL, status text NOT NULL DEFAULT 'agendado', fb_post_id text, error text, first_comment text, first_comment_image text, first_comment_done boolean NOT NULL DEFAULT false, second_comment text, second_comment_at timestamp, second_comment_done boolean NOT NULL DEFAULT false, repeat_every_days integer, repeat_until timestamp, delete_after_repeat boolean NOT NULL DEFAULT false, parent_id integer, published_at timestamp, created_at timestamp NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS auto_rules (id serial PRIMARY KEY, page_id integer, keyword text NOT NULL, reply text NOT NULL, active boolean NOT NULL DEFAULT true, created_at timestamp NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS short_links (id serial PRIMARY KEY, code text NOT NULL UNIQUE, url text NOT NULL, clicks integer NOT NULL DEFAULT 0, created_at timestamp NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS bio_links (id serial PRIMARY KEY, title text NOT NULL, url text NOT NULL, position integer NOT NULL DEFAULT 0, active boolean NOT NULL DEFAULT true, created_at timestamp NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS inbox_items (id serial PRIMARY KEY, fb_id text NOT NULL UNIQUE, page_id integer NOT NULL, sender_name text, message text, received_at timestamp, created_at timestamp NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS templates (id serial PRIMARY KEY, name text NOT NULL, message text NOT NULL DEFAULT '', first_comment text, created_at timestamp NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS schedule_grids (id serial PRIMARY KEY, page_id integer NOT NULL, name text NOT NULL, timezone text NOT NULL DEFAULT 'America/Sao_Paulo', slots jsonb NOT NULL DEFAULT '{}', created_at timestamp NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS link_clicks (id serial PRIMARY KEY, link_id integer NOT NULL, clicked_at timestamp NOT NULL DEFAULT now(), referrer text, user_agent text);
ALTER TABLE posts ADD COLUMN IF NOT EXISTS batch_id text;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS delete_at timestamp;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS deleted_at timestamp;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS first_comment_delay_minutes integer;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS first_comment_at timestamp;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS first_comment_id text;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS first_comment_delete_after_minutes integer;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS first_comment_delete_at timestamp;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS first_comment_deleted_at timestamp;
CREATE INDEX IF NOT EXISTS posts_status_scheduled_idx ON posts (status, scheduled_at);
CREATE INDEX IF NOT EXISTS posts_status_second_comment_idx ON posts (status, second_comment_at);
CREATE INDEX IF NOT EXISTS posts_status_delete_idx ON posts (status, delete_at);
CREATE INDEX IF NOT EXISTS posts_status_first_comment_idx ON posts (status, first_comment_at);
CREATE INDEX IF NOT EXISTS posts_first_comment_delete_idx ON posts (first_comment_delete_at);
ALTER TABLE auto_rules ADD COLUMN IF NOT EXISTS name text;
ALTER TABLE auto_rules ADD COLUMN IF NOT EXISTS listen_on text DEFAULT 'comentario';
ALTER TABLE auto_rules ADD COLUMN IF NOT EXISTS public_replies text;
ALTER TABLE auto_rules ADD COLUMN IF NOT EXISTS stage2_keywords text;
ALTER TABLE auto_rules ADD COLUMN IF NOT EXISTS stage2_button text;
ALTER TABLE auto_rules ADD COLUMN IF NOT EXISTS stage2_message text;
ALTER TABLE auto_rules ADD COLUMN IF NOT EXISTS track_clicks boolean DEFAULT false;
ALTER TABLE auto_rules ADD COLUMN IF NOT EXISTS triggered_count integer DEFAULT 0;
ALTER TABLE auto_rules ADD COLUMN IF NOT EXISTS dms_sent_count integer DEFAULT 0;
ALTER TABLE auto_rules ADD COLUMN IF NOT EXISTS public_replies_count integer DEFAULT 0;
ALTER TABLE auto_rules ADD COLUMN IF NOT EXISTS dms_seen_count integer DEFAULT 0;
ALTER TABLE short_links ADD COLUMN IF NOT EXISTS tag text;
ALTER TABLE short_links ADD COLUMN IF NOT EXISTS expires_at timestamp;
CREATE TABLE IF NOT EXISTS login_attempts (id serial PRIMARY KEY, ip text NOT NULL, created_at timestamp NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS login_attempts_ip_created_idx ON login_attempts (ip, created_at);
`;

export async function POST() {
  const denied = await requireAuth();
  if (denied) return denied;
  try {
    const db = getDb();
    for (const stmt of DDL.split(";").map((s) => s.trim()).filter(Boolean)) {
      await db.execute(sql.raw(stmt));
    }
    return Response.json({ ok: true, message: "Tabelas criadas/verificadas." });
  } catch (e: any) {
    return Response.json({ ok: false, error: e?.message || "Erro ao criar tabelas." }, { status: 500 });
  }
}
