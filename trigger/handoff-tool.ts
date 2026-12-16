import { AgentChat } from "@trigger.dev/sdk/chat"
import { tool } from "ai"
import { and, eq } from "drizzle-orm"
import { randomUUID } from "node:crypto"
import { z } from "zod"

import { db } from "@/lib/db"
import { bots, chatMembers, chats } from "@/lib/db/schema"

export async function getHandoffTool(groupChatId: string) {
  const members = await db
    .select({ id: bots.id, name: bots.name, job: bots.job })
    .from(chatMembers)
    .innerJoin(bots, eq(bots.id, chatMembers.botId))
    .innerJoin(chats, eq(chats.id, chatMembers.chatId))
    .where(and(eq(chatMembers.chatId, groupChatId), eq(chats.kind, "group")))

  if (members.length < 2) return undefined

  const availableBots = members.map(({ name, job }) => `${name} (${job})`).join(", ")

  return tool({
    description:
      `Hand the user's request to a better suited bot in this group and return its answer. ` +
      `Use this when another member's role is a better fit; do not use it for ordinary follow-up questions. ` +
      `Available group bots: ${availableBots}.`,
    inputSchema: z.object({
      botId: z.string().describe("The id of the group bot best suited for this request."),
      task: z
        .string()
        .trim()
        .min(1)
        .max(12_000)
        .describe("The user's request and the relevant context the receiving bot needs."),
    }),
    execute: async ({ botId, task }, { abortSignal }) => {
      const [target] = await db
        .select({ id: bots.id, name: bots.name })
        .from(chatMembers)
        .innerJoin(bots, eq(bots.id, chatMembers.botId))
        .innerJoin(chats, eq(chats.id, chatMembers.chatId))
        .where(
          and(
            eq(chatMembers.chatId, groupChatId),
            eq(bots.id, botId),
            eq(chats.kind, "group")
          )
        )
        .limit(1)

      if (!target) {
        return "Handoff unavailable: choose a bot that belongs to this group chat."
      }

      const specialist = new AgentChat({
        agent: "teammates-chat",
        id: `handoff-${groupChatId}-${randomUUID()}`,
        clientData: {
          botId: target.id,
          groupChatId,
          canHandoff: false,
        },
      })

      try {
        const response = await specialist.sendMessage(task, { abortSignal })
        const answer = (await response.text()).trim()
        return answer
          ? `${target.name}'s response:\n${answer}`
          : `${target.name} did not return a text response.`
      } finally {
        await specialist.close().catch(() => {})
      }
    },
  })
}
