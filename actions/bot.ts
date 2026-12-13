"use server"

import { auth } from "@clerk/nextjs/server"
import { revalidatePath } from "next/cache"

import { db } from "@/lib/db"
import { bots, chatMembers, chats } from "@/lib/db/schema"
import { createBotSchema } from "@/lib/schemas/bot"

export type CreateBotState = {
  success: boolean
  error?: string
  fieldErrors?: Partial<Record<"name" | "job" | "instructions", string>>
}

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
