import "server-only"

import { auth } from "@clerk/nextjs/server"
import { and, asc, desc, eq } from "drizzle-orm"

import { db } from "@/lib/db"
import { bots, chatMembers, chats } from "@/lib/db/schema"

export async function getUserChats() {
  const { userId } = await auth()

  if (!userId) return []

  const rows = await db
    .select({
      id: chats.id,
      kind: chats.kind,
      name: chats.name,
      lastMessagePreview: chats.lastMessagePreview,
      lastMessageAt: chats.lastMessageAt,
      botId: bots.id,
      botName: bots.name,
      botAvatar: bots.avatar,
      botCreatedAt: bots.createdAt,
    })
    .from(chats)
    .leftJoin(chatMembers, eq(chatMembers.chatId, chats.id))
    .leftJoin(
      bots,
      and(eq(bots.id, chatMembers.botId), eq(bots.userId, userId))
    )
    .where(eq(chats.userId, userId))
    .orderBy(desc(chats.lastMessageAt), asc(bots.createdAt))

  const chatsById = new Map<
    string,
    {
      id: string
      kind: (typeof rows)[number]["kind"]
      name: string | null
      lastMessagePreview: string | null
      lastMessageAt: Date
      botName: string | null
      botAvatar: string | null
      members: { id: string; name: string; avatar: string }[]
    }
  >()

  for (const row of rows) {
    let current = chatsById.get(row.id)
    if (!current) {
      current = {
        id: row.id,
        kind: row.kind,
        name: row.name,
        lastMessagePreview: row.lastMessagePreview,
        lastMessageAt: row.lastMessageAt,
        botName: row.botName,
        botAvatar: row.botAvatar,
        members: [],
      }
      chatsById.set(row.id, current)
    }
    if (row.botId && row.botName && row.botAvatar) {
      current.members.push({
        id: row.botId,
        name: row.botName,
        avatar: row.botAvatar,
      })
    }
  }

  return [...chatsById.values()]
}

export async function getUserBots() {
  const { userId } = await auth()
  if (!userId) return []

  return db
    .select({ id: bots.id, name: bots.name, avatar: bots.avatar })
    .from(bots)
    .where(eq(bots.userId, userId))
    .orderBy(asc(bots.createdAt))
}
