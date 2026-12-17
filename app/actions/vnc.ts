"use server"

import { auth } from "@clerk/nextjs/server"
import { Daytona } from "@daytona/sdk"
import { notFound } from "next/navigation"

import { ensureBotDesktopReady, getOrCreateBotSandbox } from "@/lib/daytona"
import { hasPaidPlan } from "@/lib/billing"
import { getChatById } from "@/queries/chats"

export async function getChatVncConnection(chatId: string) {
  await auth.protect()

  const chat = await getChatById(chatId)
  if (!chat) notFound()

  if (!(await hasPaidPlan())) return { upgradeRequired: true as const }

  const bot = chat.bot
  if (!bot) return null

  const daytona = new Daytona()

  try {
    const sandbox = await getOrCreateBotSandbox(daytona, bot.id, bot.sandboxId)

    await ensureBotDesktopReady(sandbox)

    const token = await sandbox.createAccessToken({
      operations: ["desktop"],
      ttlSeconds: 3600,
    })
    const toolboxProxyUrl = (
      sandbox as typeof sandbox & { toolboxProxyUrl?: string }
    ).toolboxProxyUrl

    if (!toolboxProxyUrl) {
      throw new Error("The sandbox VNC endpoint is unavailable.")
    }

    const websocketUrl = new URL(`/vnc/${sandbox.id}`, toolboxProxyUrl)
    websocketUrl.protocol = "wss:"
    websocketUrl.searchParams.set("daytona_token", token.accessToken)

    return { url: websocketUrl.toString(), upgradeRequired: false as const }
  } finally {
    await daytona.close()
  }
}
