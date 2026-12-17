import "server-only"

import { Daytona } from "@daytona/sdk"
import { setTimeout as sleep } from "node:timers/promises"
import { eq } from "drizzle-orm"

import { db } from "@/lib/db"
import { bots } from "@/lib/db/schema"
import {
  BOT_MEMORY_PATH,
  MAX_BOT_MEMORY_BYTES,
  MAX_BOT_MEMORY_CHARS,
} from "@/lib/bot-memory"

type DaytonaSandbox = Awaited<ReturnType<Daytona["v2"]["get"]>>

const BOT_SANDBOX_LIFECYCLE = {
  idleExpirySeconds: 30 * 60,
  onIdleTimeout: "pause",
  wakeOnRequest: true,
} as const

function isDaytonaNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "statusCode" in error &&
    error.statusCode === 404
  )
}

async function ensureBotMemoryFile(sandbox: DaytonaSandbox): Promise<void> {
  try {
    await sandbox.fs.stat(BOT_MEMORY_PATH)
  } catch (error) {
    if (!isDaytonaNotFound(error)) throw error
    await sandbox.fs.writeText(BOT_MEMORY_PATH, "")
  }
}

export async function readBotMemory(
  botId: string,
  sandboxId: string | null
): Promise<string> {
  const daytona = new Daytona()

  try {
    const sandbox = await getOrCreateBotSandbox(daytona, botId, sandboxId)
    const memory = await sandbox.fs.readText(BOT_MEMORY_PATH, {
      maxResponseBytes: MAX_BOT_MEMORY_BYTES,
    })

    return memory.slice(0, MAX_BOT_MEMORY_CHARS)
  } finally {
    await daytona.close()
  }
}

function isTerminalSandboxState(state: DaytonaSandbox["state"]): boolean {
  return state === "destroyed" || state === "destroying" || state === "error"
}

async function readyExistingSandbox(
  sandbox: DaytonaSandbox
): Promise<DaytonaSandbox | undefined> {
  if (sandbox.state === "started") return sandbox
  if (isTerminalSandboxState(sandbox.state)) return undefined

  if (sandbox.state === "paused") {
    if (sandbox.persistent !== true) return undefined
    await sandbox.resume({ timeoutSeconds: 60 })
    return sandbox
  }

  if (sandbox.state === "stopped") {
    if (sandbox.persistent !== true) return undefined
    await sandbox.start({ timeoutSeconds: 60 })
    return sandbox
  }

  try {
    await sandbox.wait({ until: "started", timeoutSeconds: 60 })
    return sandbox
  } catch (error) {
    if (isTerminalSandboxState(sandbox.state)) return undefined
    throw error
  }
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
      sandbox = await readyExistingSandbox(existingSandbox)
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
      persistent: true,
      lifecyclePolicy: BOT_SANDBOX_LIFECYCLE,
      waitSeconds: 0,
    })

    try {
      await sandbox.wait({ until: "started", timeoutSeconds: 60 })
      await sandbox.fs.writeText(BOT_MEMORY_PATH, "")

      const [updatedBot] = await db
        .update(bots)
        .set({ sandboxId: sandbox.id })
        .where(eq(bots.id, botId))
        .returning({ id: bots.id })

      if (!updatedBot) throw new Error("Bot no longer exists.")
    } catch (error) {
      try {
        await daytona.v2.delete(sandbox.id)
      } catch (cleanupError) {
        console.error(
          "Failed to clean up an unlinked Daytona sandbox:",
          cleanupError
        )
      }
      throw error
    }
  }

  await ensureBotMemoryFile(sandbox)

  return sandbox
}

export async function createBotSandbox(botId: string): Promise<string> {
  const daytona = new Daytona()
  let sandbox: DaytonaSandbox | undefined

  try {
    sandbox = await daytona.v2.create({
      name: `bot-${botId}`,
      idempotencyKey: `bot-${botId}`,
      persistent: true,
      lifecyclePolicy: BOT_SANDBOX_LIFECYCLE,
      waitSeconds: 0,
    })

    await sandbox.wait({ until: "started", timeoutSeconds: 60 })
    await sandbox.fs.writeText(BOT_MEMORY_PATH, "")

    return sandbox.id
  } catch (error) {
    if (sandbox) {
      try {
        await daytona.v2.delete(sandbox.id)
      } catch (cleanupError) {
        console.error("Failed to clean up a bot sandbox:", cleanupError)
      }
    }
    throw error
  } finally {
    await daytona.close()
  }
}

export async function ensureBotDesktopReady(
  sandbox: DaytonaSandbox
): Promise<void> {
  let status = await sandbox.computerUse.status()

  if (status.desktop === "ready") return
  if (status.desktop === "failed") {
    await sandbox.computerUse.restart()
    return
  }
  if (status.desktop === "not_started") {
    await sandbox.computerUse.start()
  }

  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    await sleep(500)
    status = await sandbox.computerUse.status()

    if (status.desktop === "ready") return
    if (status.desktop === "failed") {
      throw new Error(
        `Daytona desktop failed to start: ${status.cause.message}`
      )
    }
  }

  throw new Error("Daytona desktop did not become ready within 30 seconds.")
}

export async function deleteBotSandbox(sandboxId: string): Promise<void> {
  const daytona = new Daytona()

  try {
    try {
      await daytona.v2.delete(sandboxId)
    } catch (error) {
      if (!isDaytonaNotFound(error)) throw error
    }
  } finally {
    await daytona.close()
  }
}
