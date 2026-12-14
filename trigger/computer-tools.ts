import { Daytona } from "@daytona/sdk"
import { tool } from "ai"
import { eq } from "drizzle-orm"
import { z } from "zod"

import { db } from "@/lib/db"
import { bots, chatMembers, chats } from "@/lib/db/schema"

const MAX_TEXT_SIZE = 100_000
const MAX_TOOL_OUTPUT = 20_000

async function getBotSandboxId(chatId: string): Promise<string> {
  const [bot] = await db
    .select({ id: bots.id, sandboxId: bots.sandboxId })
    .from(chats)
    .innerJoin(chatMembers, eq(chatMembers.chatId, chats.id))
    .innerJoin(bots, eq(bots.id, chatMembers.botId))
    .where(eq(chats.id, chatId))
    .limit(1)

  if (!bot) throw new Error("This chat has no computer sandbox.")
  if (bot.sandboxId) return bot.sandboxId

  const daytona = new Daytona()
  try {
    const sandbox = await daytona.v2.create({
      name: `bot-${bot.id}`,
      idempotencyKey: `bot-${bot.id}`,
      waitSeconds: 60,
    })
    await db
      .update(bots)
      .set({ sandboxId: sandbox.id })
      .where(eq(bots.id, bot.id))
    return sandbox.id
  } finally {
    await daytona.close()
  }
}

async function withSandbox<T>(
  sandboxId: string,
  action: (sandbox: Awaited<ReturnType<Daytona["v2"]["get"]>>) => Promise<T>
): Promise<T> {
  const daytona = new Daytona()
  try {
    const sandbox = await daytona.v2.get(sandboxId)
    return await action(sandbox)
  } finally {
    await daytona.close()
  }
}

function limited(value: string): string {
  return value.length > MAX_TOOL_OUTPUT
    ? `${value.slice(0, MAX_TOOL_OUTPUT)}\n… output truncated`
    : value
}

function imageOutput(screenshot: string) {
  return {
    type: "content" as const,
    value: [
      {
        type: "file" as const,
        mediaType: "image/png",
        data: { type: "data" as const, data: screenshot },
      },
    ],
  }
}

export async function getComputerTools(chatId: string) {
  const sandboxId = await getBotSandboxId(chatId)

  const tools = {
    bash: tool({
      description:
        "Run a bash command inside this chat's isolated Daytona sandbox.",
      inputSchema: z.object({ command: z.string().min(1).max(10_000) }),
      execute: async ({ command }) =>
        withSandbox(sandboxId, async (sandbox) => {
          const result = await sandbox.process.run(command, {
            timeoutSeconds: 35,
            executionTimeoutSeconds: 30,
          })
          return {
            output: limited(result.output),
            exitCode: result.exitCode ?? null,
          }
        }),
    }),
    readFile: tool({
      description:
        "Read a UTF-8 text file from the sandbox. Use an absolute path.",
      inputSchema: z.object({ path: z.string().min(1).max(2_000) }),
      execute: async ({ path }) =>
        withSandbox(sandboxId, async (sandbox) =>
          limited(
            await sandbox.fs.readText(path, { maxResponseBytes: MAX_TEXT_SIZE })
          )
        ),
    }),
    writeFile: tool({
      description:
        "Write UTF-8 text to a file in the sandbox. Use an absolute path.",
      inputSchema: z.object({
        path: z.string().min(1).max(2_000),
        content: z.string().max(MAX_TEXT_SIZE),
      }),
      execute: async ({ path, content }) =>
        withSandbox(sandboxId, async (sandbox) => {
          await sandbox.fs.writeText(path, content, { atomic: true })
          return `Wrote ${content.length} characters to ${path}.`
        }),
    }),
    listFiles: tool({
      description: "List files and directories under an absolute sandbox path.",
      inputSchema: z.object({
        path: z.string().min(1).max(2_000),
        depth: z.number().int().min(1).max(5).default(1),
      }),
      execute: async ({ path, depth }) =>
        withSandbox(sandboxId, async (sandbox) => {
          const result = await sandbox.fs.list(path, { depth })
          return result.items
            .slice(0, 200)
            .map(({ name, path: filePath, isDir, size }) => ({
              name,
              path: filePath,
              type: isDir ? "directory" : "file",
              size,
            }))
        }),
    }),
    mouseClick: tool({
      description: "Click the sandbox desktop at screen coordinates.",
      inputSchema: z.object({
        x: z.number().int().min(0).max(7680),
        y: z.number().int().min(0).max(4320),
        button: z.enum(["left", "right", "middle"]).default("left"),
        double: z.boolean().default(false),
      }),
      execute: async (input) =>
        withSandbox(sandboxId, async (sandbox) => {
          await sandbox.computerUse.start()
          return sandbox.computerUse.mouse.click(input)
        }),
    }),
    mouseMove: tool({
      description: "Move the pointer on the sandbox desktop.",
      inputSchema: z.object({
        x: z.number().int().min(0).max(7680),
        y: z.number().int().min(0).max(4320),
      }),
      execute: async (input) =>
        withSandbox(sandboxId, async (sandbox) => {
          await sandbox.computerUse.start()
          return sandbox.computerUse.mouse.move(input)
        }),
    }),
    mouseScroll: tool({
      description: "Scroll the sandbox desktop at screen coordinates.",
      inputSchema: z.object({
        x: z.number().int().min(0).max(7680),
        y: z.number().int().min(0).max(4320),
        direction: z.enum(["up", "down"]),
        amount: z.number().int().min(1).max(20).default(3),
      }),
      execute: async (input) =>
        withSandbox(sandboxId, async (sandbox) => {
          await sandbox.computerUse.start()
          return sandbox.computerUse.mouse.scroll(input)
        }),
    }),
    keyboardType: tool({
      description: "Type text into the focused sandbox desktop application.",
      inputSchema: z.object({ text: z.string().max(5_000) }),
      execute: async ({ text }) =>
        withSandbox(sandboxId, async (sandbox) => {
          await sandbox.computerUse.start()
          await sandbox.computerUse.keyboard.type({ text })
          return "Typed text into the focused application."
        }),
    }),
    keyboardPress: tool({
      description:
        "Press a keyboard key or hotkey in the sandbox desktop. For combinations, use hotkey such as Ctrl+L.",
      inputSchema: z.object({ key: z.string().min(1).max(80) }),
      execute: async ({ key }) =>
        withSandbox(sandboxId, async (sandbox) => {
          await sandbox.computerUse.start()
          if (key.includes("+"))
            await sandbox.computerUse.keyboard.hotkey({ keys: key })
          else await sandbox.computerUse.keyboard.key({ key })
          return `Pressed ${key}.`
        }),
    }),
    viewScreen: tool({
      description:
        "Inspect the sandbox desktop privately. The screenshot is for your visual understanding and is not shown in chat.",
      inputSchema: z.object({}),
      execute: async () =>
        withSandbox(sandboxId, async (sandbox) => {
          await sandbox.computerUse.start()
          const { screenshot } = await sandbox.computerUse.screen.screenshot({
            format: "png",
            scale: 0.75,
          })
          return { screenshot, purpose: "private-view" as const }
        }),
      toModelOutput: ({ output }) => imageOutput(output.screenshot),
    }),
    showScreen: tool({
      description:
        "Capture and show the current sandbox desktop to the user when they ask what is on screen.",
      inputSchema: z.object({}),
      execute: async () =>
        withSandbox(sandboxId, async (sandbox) => {
          await sandbox.computerUse.start()
          const { screenshot } = await sandbox.computerUse.screen.screenshot({
            format: "png",
            scale: 0.75,
          })
          return { screenshot, purpose: "user-requested" as const }
        }),
      toModelOutput: ({ output }) => imageOutput(output.screenshot),
    }),
  }

  return tools
}
