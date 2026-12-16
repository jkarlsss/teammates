import "server-only"

import { auth } from "@clerk/nextjs/server"
import { asc, eq, and } from "drizzle-orm"

import { db } from "@/lib/db"
import { bots, chatMembers, chats } from "@/lib/db/schema"

export async function getChatById(chatId: string) {
  const { userId } = await auth()

  if (!userId) return null

  const [row] = await db
    .select({
      id: chats.id,
      kind: chats.kind,
      name: chats.name,
      botId: bots.id,
      sandboxId: bots.sandboxId,
      botName: bots.name,
      botAvatar: bots.avatar,
      botJob: bots.job,
      botInstructions: bots.instructions,
    })
    .from(chats)
    .leftJoin(chatMembers, eq(chatMembers.chatId, chats.id))
    .leftJoin(bots, eq(bots.id, chatMembers.botId))
    .where(
      and(
        eq(chats.id, chatId),
        eq(chats.userId, userId),
        eq(bots.userId, userId)
      )
    )
    .orderBy(asc(chatMembers.joinedAt))
    .limit(1)

  if (!row) return null

  const memberRows = await db
    .select({ id: bots.id, name: bots.name, avatar: bots.avatar })
    .from(chatMembers)
    .innerJoin(bots, eq(bots.id, chatMembers.botId))
    .innerJoin(chats, eq(chats.id, chatMembers.chatId))
    .where(
      and(
        eq(chatMembers.chatId, chatId),
        eq(chats.userId, userId),
        eq(bots.userId, userId)
      )
    )
    .orderBy(asc(chatMembers.joinedAt))

  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    members: memberRows,
    bot:
      row.botId && row.botName && row.botAvatar && row.botJob
        ? {
            id: row.botId,
            sandboxId: row.sandboxId,
            name: row.botName,
            avatar: row.botAvatar,
            job: row.botJob,
            instructions: row.botInstructions ?? "",
          }
        : null,
  }
}
