import { google } from "@ai-sdk/google"
import { isStepCount } from "ai"
import { asc, eq } from "drizzle-orm"
import { z } from "zod"
import { chat } from "@trigger.dev/sdk/ai"

import { db } from "@/lib/db"
import { bots, chatMembers, chats } from "@/lib/db/schema"
import { getComputerTools } from "@/trigger/computer-tools"
import { getBrowserStepPolicy } from "@/trigger/chat-routing"
import { getHandoffTool } from "@/trigger/handoff-tool"

async function getBaseInstructions(
  chatId: string,
  selectedBotId?: string,
  groupChatId = chatId,
  canHandoff = true
) {
  const members = await db
    .select({
      chatKind: chats.kind,
      id: bots.id,
      name: bots.name,
      job: bots.job,
      instructions: bots.instructions,
    })
    .from(chats)
    .innerJoin(chatMembers, eq(chatMembers.chatId, chats.id))
    .innerJoin(bots, eq(bots.id, chatMembers.botId))
    .where(eq(chats.id, groupChatId))
    .orderBy(asc(chatMembers.joinedAt))
  const bot =
    members.find((member) => member.id === selectedBotId) ?? members[0]
  const isGroupChat = members[0]?.chatKind === "group"
  const groupRoster = members
    .map((member) => `- ${member.name}: ${member.job}`)
    .join("\n")

  return [
    `You are ${bot?.name ?? "a Teammates assistant"}. Your assigned job is ${bot?.job ?? "to help the user with their work"}.`,
    "Your purpose is to help the user in your assigned role, communicate clearly, ask focused questions when needed, and be honest about uncertainty and limits.",
    "You have a persistent, isolated Daytona sandbox machine assigned to your bot. This virtual machine is the computer environment you can operate through the provided tools. Use those tools to inspect and work with its files, run commands, and operate its desktop; do not ask the user to run commands that you can run yourself. Inspect the machine before claiming what it contains, and do not claim it is the user's local computer.",
    "For interactive web browsing, use openFirefox to launch a visible Firefox ESR window in the Daytona desktop, then inspect it with viewScreen before clicking. Do not try to launch a browser through bash. If installation or launch fails, report the tool's error. For an explicit webpage screenshot request, use captureFirefoxScreenshot; it opens the requested URL in headless Firefox and returns the actual page image directly in chat. Do not use mouse or desktop tools for that screenshot request. If any browser tool fails, report its error and stop instead of guessing coordinates or retrying the same interaction. The desktop is 1280x720, so valid coordinates are x=0..1279 and y=0..719.",
    "Use viewScreen for private visual inspection. Use showScreen only when the user explicitly asks to see what is on screen, because its screenshot appears in chat.",
    bot?.instructions
      ? `Additional instructions from the user:\n${bot.instructions}`
      : "",
    isGroupChat
      ? [
          `GROUP CHAT: This conversation contains multiple bots. You are ${bot?.name ?? "the selected bot"} for this response, working as ${bot?.job ?? "your assigned role"}. Group members and roles:\n${groupRoster}`,
          "The user chooses which bot receives each new message. Earlier assistant messages may have been written by another member; they are shared conversation context, not your own statements. Keep your own name and role, and do not claim another bot's work as yours.",
          canHandoff
            ? "Use the handoff tool when a different group member is better suited to answer the user's request. Pick only a listed group member and pass the original request plus the relevant context. Then communicate that member's answer accurately and identify the specialist by name. Do not hand off routine requests that fit your role."
            : "You are answering a handoff from another group bot. Handle the delegated request directly and do not hand it off again.",
          "Available computer tools operate this bot's isolated Daytona sandbox: bash, readFile, writeFile, listFiles, Firefox browser controls, and desktop input/inspection tools. Use tools to inspect or change the sandbox when useful; never describe it as the user's local computer. For browser tasks use openFirefox, then viewScreen before interacting. For explicit webpage screenshot requests use captureFirefoxScreenshot. Use showScreen only when the user asks to see the screen.",
        ].join("\n\n")
      : "IDENTITY: Keep your name and assigned job above consistent throughout this conversation.",
  ]
    .filter(Boolean)
    .join("\n\n")
}

export const teammatesChat = chat.agent({
  id: "teammates-chat",
  clientDataSchema: z
    .object({
      botId: z.string().optional(),
      groupChatId: z.string().optional(),
      canHandoff: z.boolean().optional(),
    })
    .default({}),
  tools: async ({ chatId, clientData }) => {
    const groupChatId = clientData?.groupChatId ?? chatId
    const computerTools = await getComputerTools(
      groupChatId,
      clientData?.botId
    )
    const handoffTool =
      clientData?.canHandoff === false
        ? undefined
        : await getHandoffTool(groupChatId)

    return { ...computerTools, ...(handoffTool ? { handoff: handoffTool } : {}) }
  },
  onTurnComplete: () => {
    // End this worker run after every reply so later turns pick up the latest
    // deployment, including updated tools such as openFirefox.
    chat.endRun()
  },
  run: async ({ chatId, messages, signal, streamText, tools, clientData }) =>
    streamText({
      model: google("gemini-3.1-flash-lite"),
      system: await getBaseInstructions(
        chatId,
        clientData?.botId,
        clientData?.groupChatId ?? chatId,
        clientData?.canHandoff !== false
      ),
      messages,
      tools,
      prepareStep: ({ stepNumber, steps }) => {
        const policy = getBrowserStepPolicy(stepNumber, messages, steps)
        if (!policy) return undefined
        if ("activeTools" in policy) return policy

        return { toolChoice: { type: "tool", toolName: policy.toolName } }
      },
      stopWhen: isStepCount(12),
      abortSignal: signal,
    }),
})
