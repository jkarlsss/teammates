import "server-only"

import { Daytona } from "@daytona/sdk"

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
