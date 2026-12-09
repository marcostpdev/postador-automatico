import {
  pgTable, serial, text, integer, boolean, timestamp, jsonb, primaryKey,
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
  userToken: text("user_token"),
  longToken: text("long_token"),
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
  secondComment: text("second_comment"),
  secondCommentAt: timestamp("second_comment_at"),
  secondCommentDone: boolean("second_comment_done").default(false).notNull(),
  repeatEveryDays: integer("repeat_every_days"),
  repeatUntil: timestamp("repeat_until"),
  deleteAfterRepeat: boolean("delete_after_repeat").default(false).notNull(),
  parentId: integer("parent_id"),
  publishedAt: timestamp("published_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const autoRules = pgTable("auto_rules", {
  id: serial("id").primaryKey(),
  pageId: integer("page_id"), // null = todas as páginas
  keyword: text("keyword").notNull(),
  reply: text("reply").notNull(),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const shortLinks = pgTable("short_links", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  url: text("url").notNull(),
  clicks: integer("clicks").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const bioLinks = pgTable("bio_links", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  url: text("url").notNull(),
  position: integer("position").default(0).notNull(),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const inboxItems = pgTable("inbox_items", {
  id: serial("id").primaryKey(),
  fbId: text("fb_id").notNull().unique(),
  pageId: integer("page_id").notNull(),
  senderName: text("sender_name"),
  message: text("message"),
  receivedAt: timestamp("received_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
