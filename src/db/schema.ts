import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

const now = () => Date.now();

// The people who have opened the app, keyed by the Gateway's user id.
export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  createdAt: integer("created_at").notNull().$defaultFn(now),
});

export const categories = sqliteTable(
  "categories",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    groupLabel: text("group_label").notNull().default(""),
    // Set by an admin: every member may pick it for games.
    shared: integer("shared", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at").notNull().$defaultFn(now),
    updatedAt: integer("updated_at").notNull().$defaultFn(now),
  },
  (table) => [
    index("categories_owner_idx").on(table.ownerId),
    index("categories_shared_idx").on(table.shared),
  ],
);

export const questions = sqliteTable(
  "questions",
  {
    id: text("id").primaryKey(),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    answer: text("answer").notNull(),
    points: integer("points").notNull(),
    createdAt: integer("created_at").notNull().$defaultFn(now),
  },
  (table) => [index("questions_category_idx").on(table.categoryId)],
);

// Shared categories a member doesn't want offered in game setup.
export const hiddenCategories = sqliteTable(
  "hidden_categories",
  {
    userId: text("user_id").notNull(),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.userId, table.categoryId] })],
);

// A game keeps its whole board, teams and turn in `state` (JSON), so every
// move is one row update guarded by `version`. The board holds copies of its
// questions: deleting a category leaves existing boards whole.
export const games = sqliteTable(
  "games",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    name: text("name").notNull(),
    status: text("status", { enum: ["active", "finished"] })
      .notNull()
      .default("active"),
    state: text("state").notNull(),
    version: integer("version").notNull().default(0),
    createdAt: integer("created_at").notNull().$defaultFn(now),
    updatedAt: integer("updated_at").notNull().$defaultFn(now),
  },
  (table) => [index("games_owner_idx").on(table.ownerId, table.createdAt)],
);
