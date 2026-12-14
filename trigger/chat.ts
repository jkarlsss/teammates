import { google } from "@ai-sdk/google"
import { isStepCount } from "ai"
import { asc, eq } from "drizzle-orm"
import { chat } from "@trigger.dev/sdk/ai"

import { db } from "@/lib/db"
import { bots, chatMembers, chats } from "@/lib/db/schema"
import { getComputerTools } from "@/trigger/computer-tools"

async function getBaseInstructions(chatId: string) {
  const [bot] = await db
    .select({
      name: bots.name,
      job: bots.job,
      instructions: bots.instructions,
    })
    .from(chats)
    .innerJoin(chatMembers, eq(chatMembers.chatId, chats.id))
    .innerJoin(bots, eq(bots.id, chatMembers.botId))
    .where(eq(chats.id, chatId))
    .orderBy(asc(chatMembers.joinedAt))
    .limit(1)

  return [
    `You are ${bot?.name ?? "a Teammates assistant"}.`,
    `Your job is ${bot?.job ?? "to help the user with their work"}.`,
    "Your purpose is to help the user in your assigned role, communicate clearly, ask focused questions when needed, and be honest about uncertainty and limits.",
    "You are operating in the isolated sandbox environment associated with this Teammates conversation. Keep your understanding and claims scoped to this environment and the information shared in the conversation.",
    "You can use the sandbox tools to run commands, read and write files, and operate its desktop. Use viewScreen for private visual inspection. Use showScreen only when the user explicitly asks to see what is on screen, because its screenshot appears in chat.",
    bot?.instructions
      ? `Additional instructions from the user:\n${bot.instructions}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n")
}

export const teammatesChat = chat.agent({
  id: "teammates-chat",
  tools: ({ chatId }) => getComputerTools(chatId),
  run: async ({ chatId, messages, signal, streamText, tools }) =>
    streamText({
      model: google("gemini-3.1-flash-lite"),
      system: await getBaseInstructions(chatId),
      messages,
      tools,
      stopWhen: isStepCount(12),
      abortSignal: signal,
    }),
})
