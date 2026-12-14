import "server-only"

import { Daytona } from "@daytona/sdk"
import { eq } from "drizzle-orm"

import { db } from "@/lib/db"
import { bots } from "@/lib/db/schema"

type DaytonaSandbox = Awaited<ReturnType<Daytona["v2"]["get"]>>

function isDaytonaNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "statusCode" in error &&
    error.statusCode === 404
  )
}

export async function getOrCreateBotSandbox(
  daytona: Daytona,
  botId: string,
  currentSandboxId: string | null
): Promise<DaytonaSandbox> {
  let sandbox: DaytonaSandbox | undefined

  if (currentSandboxId) {
    try {
      const existingSandbox = await daytona.v2.get(currentSandboxId)
      if (
        existingSandbox.state !== "destroyed" &&
        existingSandbox.state !== "destroying" &&
        existingSandbox.state !== "error"
      ) {
        sandbox = existingSandbox
      }
    } catch (error) {
      if (!isDaytonaNotFound(error)) throw error
    }
  }

  if (!sandbox) {
    sandbox = await daytona.v2.create({
      name: `bot-${botId}`,
      idempotencyKey: currentSandboxId
        ? `bot-${botId}-recovery-${currentSandboxId}`
        : `bot-${botId}`,
      waitSeconds: 60,
    })

    await db
      .update(bots)
      .set({ sandboxId: sandbox.id })
      .where(eq(bots.id, botId))
  }

  return sandbox
}

export async function createBotSandbox(botId: string): Promise<string> {
  const daytona = new Daytona()

  try {
    const sandbox = await daytona.v2.create({
      name: `bot-${botId}`,
      idempotencyKey: `bot-${botId}`,
      waitSeconds: 0,
    })

    return sandbox.id
  } finally {
    await daytona.close()
  }
}

export async function deleteBotSandbox(sandboxId: string): Promise<void> {
  const daytona = new Daytona()

  try {
    await daytona.v2.delete(sandboxId)
  } finally {
    await daytona.close()
  }
}
