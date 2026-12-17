"use server"

import { auth } from "@clerk/nextjs/server"
import { Daytona } from "@daytona/sdk"
import { notFound } from "next/navigation"

import { ensureBotDesktopReady, getOrCreateBotSandbox } from "@/lib/daytona"
import { hasPaidPlan } from "@/lib/billing"
import { getChatById } from "@/queries/chats"
import {
  getClerkUsagePeriod,
  recordDaytonaActivity,
  UsageLimitError,
} from "@/lib/usage"

export async function getChatVncConnection(chatId: string) {
  const { userId } = await auth()
  if (!userId) await auth.protect()

  const chat = await getChatById(chatId)
  if (!chat) notFound()

  if (!(await hasPaidPlan())) return { upgradeRequired: true as const }

  const bot = chat.bot
  if (!bot) return null

  const daytona = new Daytona()

  try {
    const usagePeriod = await getClerkUsagePeriod(userId!)
    if (!usagePeriod) throw new UsageLimitError("daytona")
    try {
      await recordDaytonaActivity(userId!, bot.id, usagePeriod, 3600)
    } catch (error) {
      if (error instanceof UsageLimitError) {
        return { limitReached: true as const }
      }
      throw error
    }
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
