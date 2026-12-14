"use server"

import { auth } from "@clerk/nextjs/server"
import { Daytona } from "@daytona/sdk"
import { eq } from "drizzle-orm"
import { notFound } from "next/navigation"

import { db } from "@/lib/db"
import { bots } from "@/lib/db/schema"
import { getChatById } from "@/queries/chats"

function isDaytonaNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "statusCode" in error &&
    error.statusCode === 404
  )
}

export async function getChatVncConnection(chatId: string) {
  await auth.protect()

  const chat = await getChatById(chatId)
  if (!chat) notFound()

  const bot = chat.bot
  if (!bot) return null

  const daytona = new Daytona()

  try {
    let sandbox: Awaited<ReturnType<typeof daytona.v2.get>> | undefined

    if (bot.sandboxId) {
      try {
        sandbox = await daytona.v2.get(bot.sandboxId)
      } catch (error) {
        if (!isDaytonaNotFound(error)) throw error
      }
    }

    if (!sandbox) {
      sandbox = await daytona.v2.create({
        name: `bot-${bot.id}`,
        idempotencyKey: `bot-${bot.id}-recovery-${bot.sandboxId ?? "missing"}`,
        waitSeconds: 60,
      })

      await db
        .update(bots)
        .set({ sandboxId: sandbox.id })
        .where(eq(bots.id, bot.id))
    }

    await sandbox.computerUse.start()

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

    return websocketUrl.toString()
  } finally {
    await daytona.close()
  }
}
