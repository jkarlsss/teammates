"use server"

import { auth } from "@clerk/nextjs/server"
import { and, eq, inArray } from "drizzle-orm"
import { revalidatePath } from "next/cache"

import { db } from "@/lib/db"
import { bots, chatMembers, chats } from "@/lib/db/schema"
import { createGroupChatSchema } from "@/lib/schemas/group-chat"

export type CreateGroupChatState = {
  success: boolean
  chatId?: string
  error?: string
  fieldErrors?: Partial<Record<"name" | "botIds", string>>
}

export async function createGroupChat(
  _previousState: CreateGroupChatState,
  formData: FormData
): Promise<CreateGroupChatState> {
  const { userId } = await auth()
  if (!userId)
    return { success: false, error: "Sign in to create a group chat." }

  const parsed = createGroupChatSchema.safeParse({
    name: formData.get("name"),
    botIds: formData
      .getAll("botIds")
      .filter((value): value is string => typeof value === "string"),
  })

  if (!parsed.success) {
    const fieldErrors: CreateGroupChatState["fieldErrors"] = {}
    for (const issue of parsed.error.issues) {
      const field = issue.path[0]
      if ((field === "name" || field === "botIds") && !fieldErrors[field]) {
        fieldErrors[field] = issue.message
      }
    }
    return { success: false, fieldErrors }
  }

  const ownedBots = await db
    .select({ id: bots.id })
    .from(bots)
    .where(and(eq(bots.userId, userId), inArray(bots.id, parsed.data.botIds)))

  if (ownedBots.length !== parsed.data.botIds.length) {
    return {
      success: false,
      error: "One or more selected bots are unavailable.",
    }
  }

  let chatId: string
  try {
    chatId = await db.transaction(async (tx) => {
      const [group] = await tx
        .insert(chats)
        .values({ userId, kind: "group", name: parsed.data.name })
        .returning({ id: chats.id })

      await tx
        .insert(chatMembers)
        .values(
          parsed.data.botIds.map((botId) => ({ chatId: group.id, botId }))
        )

      return group.id
    })
  } catch {
    return {
      success: false,
      error: "We couldn't create the group chat. Please try again.",
    }
  }

  revalidatePath("/", "layout")
  return { success: true, chatId }
}
