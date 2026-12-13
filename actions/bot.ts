"use server"

import { auth } from "@clerk/nextjs/server"
import { and, eq, inArray } from "drizzle-orm"
import { revalidatePath } from "next/cache"

import { db } from "@/lib/db"
import { bots, chatMembers, chats } from "@/lib/db/schema"
import { createBotSchema } from "@/lib/schemas/bot"

export type CreateBotState = {
  success: boolean
  error?: string
  fieldErrors?: Partial<Record<"name" | "job" | "instructions", string>>
}

export type UpdateBotState = CreateBotState

export async function createBot(
  _previousState: CreateBotState,
  formData: FormData
): Promise<CreateBotState> {
  const { userId } = await auth()

  if (!userId) {
    throw new Error("Unauthorized")
  }

  const parsed = createBotSchema.safeParse({
    name: formData.get("name"),
    avatar: formData.get("avatar"),
    job: formData.get("job"),
    instructions: formData.get("instructions"),
  })

  if (!parsed.success) {
    const fieldErrors: CreateBotState["fieldErrors"] = {}

    for (const issue of parsed.error.issues) {
      const field = issue.path[0]
      if (
        (field === "name" || field === "job" || field === "instructions") &&
        !fieldErrors[field]
      ) {
        fieldErrors[field] = issue.message
      }
    }

    return {
      success: false,
      fieldErrors,
    }
  }

  try {
    await db.transaction(async (tx) => {
      const [bot] = await tx
        .insert(bots)
        .values({ ...parsed.data, userId })
        .returning({ id: bots.id })

      const [chat] = await tx
        .insert(chats)
        .values({ userId, kind: "direct" })
        .returning({ id: chats.id })

      await tx.insert(chatMembers).values({
        chatId: chat.id,
        botId: bot.id,
      })
    })
  } catch (error) {
    console.error("Failed to create bot:", error)
    return {
      success: false,
      error: "We couldn't create your bot. Please try again.",
    }
  }

  revalidatePath("/")
  return { success: true }
}

export async function updateBot(
  _previousState: UpdateBotState,
  botId: string,
  formData: FormData
): Promise<UpdateBotState> {
  const { userId } = await auth()

  if (!userId) {
    throw new Error("Unauthorized")
  }

  const parsed = createBotSchema.safeParse({
    name: formData.get("name"),
    avatar: formData.get("avatar"),
    job: formData.get("job"),
    instructions: formData.get("instructions"),
  })

  if (!parsed.success) {
    const fieldErrors: UpdateBotState["fieldErrors"] = {}

    for (const issue of parsed.error.issues) {
      const field = issue.path[0]
      if (
        (field === "name" || field === "job" || field === "instructions") &&
        !fieldErrors[field]
      ) {
        fieldErrors[field] = issue.message
      }
    }

    return { success: false, fieldErrors }
  }

  try {
    const [updatedBot] = await db
      .update(bots)
      .set(parsed.data)
      .where(and(eq(bots.id, botId), eq(bots.userId, userId)))
      .returning({ id: bots.id })

    if (!updatedBot) {
      return {
        success: false,
        error: "We couldn't update this bot. Please try again.",
      }
    }
  } catch (error) {
    console.error("Failed to update bot:", error)
    return {
      success: false,
      error: "We couldn't update this bot. Please try again.",
    }
  }

  revalidatePath("/", "layout")
  return { success: true }
}

export async function deleteBot(botId: string): Promise<{
  success: boolean
  error?: string
}> {
  const { userId } = await auth()

  if (!userId) {
    throw new Error("Unauthorized")
  }

  try {
    const deleted = await db.transaction(async (tx) => {
      const [ownedBot] = await tx
        .select({ id: bots.id })
        .from(bots)
        .where(and(eq(bots.id, botId), eq(bots.userId, userId)))
        .limit(1)

      if (!ownedBot) return false

      const directChats = await tx
        .select({ id: chats.id })
        .from(chats)
        .innerJoin(chatMembers, eq(chatMembers.chatId, chats.id))
        .where(
          and(
            eq(chatMembers.botId, botId),
            eq(chats.userId, userId),
            eq(chats.kind, "direct")
          )
        )

      if (directChats.length > 0) {
        await tx.delete(chats).where(
          and(
            eq(chats.userId, userId),
            inArray(
              chats.id,
              directChats.map((chat) => chat.id)
            )
          )
        )
      }

      const [deletedBot] = await tx
        .delete(bots)
        .where(and(eq(bots.id, botId), eq(bots.userId, userId)))
        .returning({ id: bots.id })

      return Boolean(deletedBot)
    })

    if (!deleted) {
      return {
        success: false,
        error: "We couldn't delete this bot. Please try again.",
      }
    }
  } catch (error) {
    console.error("Failed to delete bot:", error)
    return {
      success: false,
      error: "We couldn't delete this bot. Please try again.",
    }
  }

  revalidatePath("/", "layout")
  return { success: true }
}
