"use server"

import { auth } from "@clerk/nextjs/server"
import { and, eq, inArray } from "drizzle-orm"
import { revalidatePath } from "next/cache"

import { db } from "@/lib/db"
import { hasPaidPlan } from "@/lib/billing"
import { bots, chatMembers, chats } from "@/lib/db/schema"
import {
  createGroupChatSchema,
  updateGroupChatSchema,
} from "@/lib/schemas/group-chat"

export type CreateGroupChatState = {
  success: boolean
  chatId?: string
  error?: string
  upgradeRequired?: boolean
  fieldErrors?: Partial<Record<"name" | "botIds", string>>
}

export type UpdateGroupChatState = CreateGroupChatState

export async function createGroupChat(
  _previousState: CreateGroupChatState,
  formData: FormData
): Promise<CreateGroupChatState> {
  const { userId } = await auth()
  if (!userId)
    return { success: false, error: "Sign in to create a group chat." }

  if (!(await hasPaidPlan())) {
    return { success: false, upgradeRequired: true }
  }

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

export async function updateGroupChat(
  _previousState: UpdateGroupChatState,
  chatId: string,
  formData: FormData
): Promise<UpdateGroupChatState> {
  const { userId } = await auth()
  if (!userId) {
    return { success: false, error: "Sign in to update a group chat." }
  }

  if (!(await hasPaidPlan())) {
    return { success: false, upgradeRequired: true }
  }

  const parsed = updateGroupChatSchema.safeParse({
    name: formData.get("name"),
    botIds: formData.getAll("botIds"),
  })

  if (!parsed.success) {
    const fieldErrors: UpdateGroupChatState["fieldErrors"] = {}
    for (const issue of parsed.error.issues) {
      const field = issue.path[0]
      if ((field === "name" || field === "botIds") && !fieldErrors[field]) {
        fieldErrors[field] = issue.message
      }
    }
    return { success: false, fieldErrors }
  }

  try {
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

    const updated = await db.transaction(async (tx) => {
      const [group] = await tx
        .update(chats)
        .set({ name: parsed.data.name })
        .where(
          and(
            eq(chats.id, chatId),
            eq(chats.userId, userId),
            eq(chats.kind, "group")
          )
        )
        .returning({ id: chats.id })

      if (!group) return false

      await tx.delete(chatMembers).where(eq(chatMembers.chatId, chatId))
      await tx
        .insert(chatMembers)
        .values(parsed.data.botIds.map((botId) => ({ chatId, botId })))
      return true
    })

    if (!updated) {
      return {
        success: false,
        error: "We couldn't update this group chat. Please try again.",
      }
    }
  } catch {
    return {
      success: false,
      error: "We couldn't update this group chat. Please try again.",
    }
  }

  revalidatePath("/", "layout")
  return { success: true }
}

export async function deleteGroupChat(chatId: string): Promise<{
  success: boolean
  error?: string
}> {
  const { userId } = await auth()
  if (!userId) {
    return { success: false, error: "Sign in to delete a group chat." }
  }

  try {
    const [deleted] = await db
      .delete(chats)
      .where(
        and(
          eq(chats.id, chatId),
          eq(chats.userId, userId),
          eq(chats.kind, "group")
        )
      )
      .returning({ id: chats.id })

    if (!deleted) {
      return {
        success: false,
        error: "We couldn't delete this group chat. Please try again.",
      }
    }
  } catch {
    return {
      success: false,
      error: "We couldn't delete this group chat. Please try again.",
    }
  }

  revalidatePath("/", "layout")
  return { success: true }
}
