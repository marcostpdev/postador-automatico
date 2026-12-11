import {
  pgTable, serial, text, integer, boolean, timestamp, jsonb, primaryKey, index,
} from "drizzle-orm/pg-core";

// Configurações chave/valor (App ID, App Secret, nome do perfil da bio etc.)
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull().default(""),
});

export const accounts = pgTable("accounts", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  fbUserId: text("fb_user_id"),
  fbPictureUrl: text("fb_picture_url"),
  userToken: text("user_token"),
  longToken: text("long_token"),
  // Expiração do acesso do perfil (token de longa duração, ~60 dias).
  // tokenNeverExpires = a Meta respondeu expires_at=0 (não expira).
  tokenExpiresAt: timestamp("token_expires_at"),
  tokenNeverExpires: boolean("token_never_expires").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const pages = pgTable("pages", {
  id: serial("id").primaryKey(),
  fbPageId: text("fb_page_id").notNull().unique(),
  name: text("name").notNull(),
  category: text("category"),
  pageToken: text("page_token"),
  accountId: integer("account_id"),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const pageGroups = pgTable("page_groups", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const pageGroupPages = pgTable(
  "page_group_pages",
  {
    groupId: integer("group_id").notNull(),
    pageId: integer("page_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.pageId] })]
);

export const posts = pgTable("posts", {
  id: serial("id").primaryKey(),
  pageId: integer("page_id").notNull(),
  message: text("message").notNull().default(""),
  link: text("link"),
  mediaUrls: jsonb("media_urls").$type<string[]>().default([]).notNull(),
  postType: text("post_type").notNull().default("feed"), // feed | reels | story
  scheduledAt: timestamp("scheduled_at").notNull(),
  status: text("status").notNull().default("agendado"), // agendado | publicado | falha
  fbPostId: text("fb_post_id"),
  error: text("error"),
  firstComment: text("first_comment"),
  firstCommentImage: text("first_comment_image"),
  firstCommentDone: boolean("first_comment_done").default(false).notNull(),
  // Atraso do 1º comentário: minutos depois do post (0/null = junto) e o
  // horário em que ele deve sair (gravado na publicação). O ID do
  // comentário no Facebook fica salvo para a exclusão programada dele.
  firstCommentDelayMinutes: integer("first_comment_delay_minutes"),
  firstCommentAt: timestamp("first_comment_at"),
  firstCommentId: text("first_comment_id"),
  firstCommentDeleteAfterMinutes: integer("first_comment_delete_after_minutes"),
  firstCommentDeleteAt: timestamp("first_comment_delete_at"),
  firstCommentDeletedAt: timestamp("first_comment_deleted_at"),
  secondComment: text("second_comment"),
  secondCommentAt: timestamp("second_comment_at"),
  secondCommentDone: boolean("second_comment_done").default(false).notNull(),
  repeatEveryDays: integer("repeat_every_days"),
  repeatUntil: timestamp("repeat_until"),
  deleteAfterRepeat: boolean("delete_after_repeat").default(false).notNull(),
  batchId: text("batch_id"),
  deleteAt: timestamp("delete_at"),
  deletedAt: timestamp("deleted_at"),
  parentId: integer("parent_id"),
  publishedAt: timestamp("published_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [
  // O robô roda a cada 1 min e busca vencidos por (status, horário) nas três
  // filas: posts, 2ºs comentários e exclusões programadas.
  index("posts_status_scheduled_idx").on(t.status, t.scheduledAt),
  index("posts_status_second_comment_idx").on(t.status, t.secondCommentAt),
  index("posts_status_delete_idx").on(t.status, t.deleteAt),
  index("posts_status_first_comment_idx").on(t.status, t.firstCommentAt),
  index("posts_first_comment_delete_idx").on(t.firstCommentDeleteAt),
]);

export const templates = pgTable("templates", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  message: text("message").notNull().default(""),
  firstComment: text("first_comment"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const scheduleGrids = pgTable("schedule_grids", {
  id: serial("id").primaryKey(),
  pageId: integer("page_id").notNull(),
  name: text("name").notNull(),
  timezone: text("timezone").notNull().default("America/Sao_Paulo"),
  slots: jsonb("slots").$type<Record<string, string[]>>().default({}).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const autoRules = pgTable("auto_rules", {
  id: serial("id").primaryKey(),
  pageId: integer("page_id"), // null = todas as páginas
  name: text("name"),
  keyword: text("keyword").notNull(),
  reply: text("reply").notNull(),
  listenOn: text("listen_on").default("comentario"),
  publicReplies: text("public_replies"),
  stage2Keywords: text("stage2_keywords"),
  stage2Button: text("stage2_button"),
  stage2Message: text("stage2_message"),
  trackClicks: boolean("track_clicks").default(false),
  triggeredCount: integer("triggered_count").default(0),
  dmsSentCount: integer("dms_sent_count").default(0),
  publicRepliesCount: integer("public_replies_count").default(0),
  dmsSeenCount: integer("dms_seen_count").default(0),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const shortLinks = pgTable("short_links", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  url: text("url").notNull(),
  clicks: integer("clicks").default(0).notNull(),
  tag: text("tag"),
  expiresAt: timestamp("expires_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const linkClicks = pgTable("link_clicks", {
  id: serial("id").primaryKey(),
  linkId: integer("link_id").notNull(),
  clickedAt: timestamp("clicked_at").defaultNow().notNull(),
  referrer: text("referrer"),
  userAgent: text("user_agent"),
});

export const bioLinks = pgTable("bio_links", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  url: text("url").notNull(),
  position: integer("position").default(0).notNull(),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Tentativas de login que FALHARAM no painel (blindagem contra adivinhação
// de senha): uma linha por falha, por IP. Ver lib/login-guard.ts.
export const loginAttempts = pgTable("login_attempts", {
  id: serial("id").primaryKey(),
  ip: text("ip").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [
  index("login_attempts_ip_created_idx").on(t.ip, t.createdAt),
]);

export const inboxItems = pgTable("inbox_items", {
  id: serial("id").primaryKey(),
  fbId: text("fb_id").notNull().unique(),
  pageId: integer("page_id").notNull(),
  senderName: text("sender_name"),
  message: text("message"),
  receivedAt: timestamp("received_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
