"use server"

import { auth } from "@clerk/nextjs/server"
import { and, eq, inArray, sql } from "drizzle-orm"
import { nanoid } from "nanoid"
import { revalidatePath } from "next/cache"

import { db } from "@/lib/db"
import { bots, chatMembers, chats } from "@/lib/db/schema"
import { createBotSandbox, deleteBotSandbox } from "@/lib/daytona"
import { hasPaidPlan } from "@/lib/billing"
import { createBotSchema } from "@/lib/schemas/bot"
import { UsageLimitError, USAGE_LIMITS } from "@/lib/usage"

export type CreateBotState = {
  success: boolean
  error?: string
  upgradeRequired?: boolean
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

  if (!(await hasPaidPlan())) {
    return { success: false, upgradeRequired: true }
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

  const botId = nanoid()
  let sandboxId: string | undefined

  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${userId}))`)
      const existingBots = await tx
        .select({ id: bots.id })
        .from(bots)
        .where(eq(bots.userId, userId))

      if (existingBots.length >= USAGE_LIMITS.activeBots) {
        throw new UsageLimitError("bots")
      }

      await tx.insert(bots).values({
        id: botId,
        ...parsed.data,
        userId,
      })
    })

    sandboxId = await createBotSandbox(botId)

    await db.transaction(async (tx) => {
      await tx
        .update(bots)
        .set({ sandboxId, sandboxLastActiveAt: new Date() })
        .where(and(eq(bots.id, botId), eq(bots.userId, userId)))

      const [chat] = await tx
        .insert(chats)
        .values({ userId, kind: "direct" })
        .returning({ id: chats.id })

      await tx.insert(chatMembers).values({
        chatId: chat.id,
        botId,
      })
    })
  } catch (error) {
    if (sandboxId) {
      try {
        await deleteBotSandbox(sandboxId)
      } catch (cleanupError) {
        console.error(
          "Failed to clean up sandbox after bot creation error:",
          cleanupError
        )
      }
    }

    await db
      .delete(bots)
      .where(and(eq(bots.id, botId), eq(bots.userId, userId)))
      .catch(() => undefined)

    if (error instanceof UsageLimitError && error.limit === "bots") {
      return {
        success: false,
        error: `Your plan includes up to ${USAGE_LIMITS.activeBots} bots. Delete a bot before creating another.`,
      }
    }

    if (
      typeof error === "object" &&
      error !== null &&
      "statusCode" in error &&
      error.statusCode === 401 &&
      "code" in error &&
      error.code === "UNAUTHORIZED"
    ) {
      const traceId = "traceId" in error ? error.traceId : undefined
      console.error("Daytona rejected the configured API credentials.", {
        traceId: typeof traceId === "string" ? traceId : undefined,
      })

      return {
        success: false,
        error:
          "Daytona rejected its API key. Set DAYTONA_API_KEY to an active Daytona v2 project API key, then try again.",
      }
    }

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
    const [ownedBot] = await db
      .select({ id: bots.id, sandboxId: bots.sandboxId })
      .from(bots)
      .where(and(eq(bots.id, botId), eq(bots.userId, userId)))
      .limit(1)

    if (!ownedBot) {
      return {
        success: false,
        error: "We couldn't delete this bot. Please try again.",
      }
    }

    if (ownedBot.sandboxId) {
      await deleteBotSandbox(ownedBot.sandboxId)
    }

    const deleted = await db.transaction(async (tx) => {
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

      const groupChats = await tx
        .select({ id: chats.id })
        .from(chats)
        .innerJoin(chatMembers, eq(chatMembers.chatId, chats.id))
        .where(
          and(
            eq(chatMembers.botId, botId),
            eq(chats.userId, userId),
            eq(chats.kind, "group")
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

      if (deletedBot) {
        for (const groupChat of groupChats) {
          const [remainingMember] = await tx
            .select({ botId: chatMembers.botId })
            .from(chatMembers)
            .where(eq(chatMembers.chatId, groupChat.id))
            .limit(1)

          if (!remainingMember) {
            await tx
              .delete(chats)
              .where(and(eq(chats.id, groupChat.id), eq(chats.userId, userId)))
          }
        }
      }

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
