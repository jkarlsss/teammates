import { nanoid } from "nanoid"
import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core"
import { createInsertSchema } from "drizzle-zod"

export const bots = pgTable(
  "bots",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => nanoid()),
    userId: text("user_id").notNull(),
    name: text("name").notNull(),
    avatar: text("avatar")
      .notNull()
      .$defaultFn(() => nanoid()),
    job: text("job").notNull(),
    instructions: text("instructions"),
    sandboxId: text("sandbox_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("bots_user_id_idx").on(table.userId)]
)

const baseInsertBotSchema = createInsertSchema(bots)

export const insertBotSchema = baseInsertBotSchema.extend({
  name: baseInsertBotSchema.shape.name
    .trim()
    .min(1, "Give your bot a name.")
    .max(120),
  job: baseInsertBotSchema.shape.job
    .trim()
    .min(1, "Describe your bot's job.")
    .max(120),
})

