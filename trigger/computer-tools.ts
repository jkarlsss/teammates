import { Daytona } from "@daytona/sdk"
import { tool } from "ai"
import { randomUUID } from "node:crypto"
import { mkdtemp, readFile, rmdir, stat, unlink } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { eq } from "drizzle-orm"
import { setTimeout as sleep } from "node:timers/promises"
import { z } from "zod"

import {
  createFirefoxScreenshotScript,
  FIREFOX_AUTOMATION_PYTHON,
  getDaytonaDisplay,
  ensureFirefoxExecutable,
  ensureFirefoxWebDriver,
  isFirefoxScreenshotTarget,
} from "@/lib/daytona-browser"
import { ensureBotDesktopReady, getOrCreateBotSandbox } from "@/lib/daytona"
import {
  BOT_MEMORY_PATH,
  botMemoryContentSchema,
  isBotMemoryPath,
  MAX_BOT_MEMORY_BYTES,
  MAX_BOT_MEMORY_CHARS,
} from "@/lib/bot-memory"
import { db } from "@/lib/db"
import { bots, chatMembers, chats } from "@/lib/db/schema"
import {
  getClerkUsagePeriod,
  recordDaytonaActivity,
  UsageLimitError,
} from "@/lib/usage"

const MAX_TEXT_SIZE = 100_000
const MAX_TOOL_OUTPUT = 20_000
const MAX_SCREENSHOT_SIZE_BYTES = 700_000
const MAX_KEYBOARD_TEXT_LENGTH = 4_096
const SCREEN_WIDTH = 1280
const SCREEN_HEIGHT = 720
const webUrlSchema = z
  .string()
  .url()
  .max(2_048)
  .refine(
    (url) => url.startsWith("https://") || url.startsWith("http://"),
    "Use an HTTP or HTTPS URL."
  )
const screenshotTargetSchema = z
  .string()
  .url()
  .max(2_048)
  .refine(
    isFirefoxScreenshotTarget,
    "Use an HTTP or HTTPS URL, or a file URL inside the bot workspace."
  )
  .refine((url) => {
    try {
      const target = new URL(url)
      return (
        target.protocol !== "file:" ||
        !isBotMemoryPath(decodeURIComponent(target.pathname))
      )
    } catch {
      return false
    }
  }, "Persistent memory cannot be accessed through screenshot capture.")

async function getBotSandboxContext(
  chatId: string,
  selectedBotId?: string
): Promise<{ sandboxId: string }> {
  const members = await db
    .select({
      id: bots.id,
      sandboxId: bots.sandboxId,
    })
    .from(chats)
    .innerJoin(chatMembers, eq(chatMembers.chatId, chats.id))
    .innerJoin(bots, eq(bots.id, chatMembers.botId))
    .where(eq(chats.id, chatId))
  const bot =
    members.find((member) => member.id === selectedBotId) ?? members[0]

  if (!bot) throw new Error("This chat has no computer sandbox.")

  const daytona = new Daytona()
  try {
    const [chat] = await db
      .select({ userId: chats.userId })
      .from(chats)
      .where(eq(chats.id, chatId))
      .limit(1)
    const period = chat ? await getClerkUsagePeriod(chat.userId) : null
    if (!chat || !period) throw new UsageLimitError("daytona")
    await recordDaytonaActivity(chat.userId, bot.id, period)
    const sandbox = await getOrCreateBotSandbox(daytona, bot.id, bot.sandboxId)
    return { sandboxId: sandbox.id }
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
    const [bot] = await db
      .select({ id: bots.id, userId: bots.userId })
      .from(bots)
      .where(eq(bots.sandboxId, sandboxId))
      .limit(1)
    const period = bot ? await getClerkUsagePeriod(bot.userId) : null
    if (!bot || !period) throw new UsageLimitError("daytona")
    await recordDaytonaActivity(bot.userId, bot.id, period)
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
        mediaType: "image/jpeg",
        data: { type: "data" as const, data: screenshot },
      },
    ],
  }
}

async function captureDesktopScreenshot(
  sandbox: Awaited<ReturnType<Daytona["v2"]["get"]>>
) {
  for (const options of [
    { format: "jpeg" as const, quality: 50, scale: 1 },
    { format: "jpeg" as const, quality: 40, scale: 0.75 },
    { format: "jpeg" as const, quality: 30, scale: 0.5 },
  ]) {
    const capture = await sandbox.computerUse.screen.screenshot(options)
    if (capture.sizeBytes <= MAX_SCREENSHOT_SIZE_BYTES) {
      return {
        success: true as const,
        screenshot: capture.screenshot,
        mediaType: "image/jpeg" as const,
      }
    }
  }

  return {
    success: false as const,
    error: "The desktop screenshot is too large to send in chat.",
    details: "Try closing busy windows and capture the screen again.",
  }
}

export async function getComputerTools(chatId: string, selectedBotId?: string) {
  const { sandboxId } = await getBotSandboxContext(chatId, selectedBotId)

  const tools = {
    openFirefox: tool({
      description:
        "Open a web page in Firefox in this bot's Daytona sandbox. If Firefox is missing, this tool installs Firefox ESR before launching it. Use this tool for browser tasks instead of trying to launch Firefox through bash. After opening, use viewScreen and the desktop input tools to inspect and navigate the page.",
      inputSchema: z.object({
        url: webUrlSchema,
      }),
      execute: async ({ url }) =>
        withSandbox(sandboxId, async (sandbox) => {
          await ensureBotDesktopReady(sandbox)
          const display = await getDaytonaDisplay(sandbox)

          const firefox = await ensureFirefoxExecutable(sandbox)
          if (!firefox.success) return firefox

          try {
            const processHandle = await sandbox.process.start(
              { argv: [firefox.executable, "--new-window", url] },
              {
                name: "firefox",
                env: { DISPLAY: display, MOZ_ENABLE_WAYLAND: "0" },
              }
            )
            await sleep(5_000)
            const processStatus = await processHandle.get()
            if (processStatus.state !== "running") {
              const logs = await processHandle.logs()
              const details = logs.items.map(({ data }) => data).join("")
              return {
                success: false,
                error:
                  "Firefox did not stay running to open the requested page.",
                details: limited(
                  details ||
                    `Firefox process state was ${processStatus.state}; exit code ${processStatus.exitCode ?? "unknown"}.`
                ),
              }
            }
            return {
              success: true,
              message:
                "Firefox was launched. Use viewScreen to inspect the page before interacting with it.",
              processId: processHandle.id,
            }
          } catch (error) {
            return {
              success: false,
              error: "Firefox was found but could not be launched.",
              details: limited(
                error instanceof Error ? error.message : String(error)
              ),
            }
          }
        }),
    }),
    captureFirefoxScreenshot: tool({
      description:
        "Capture a webpage or a file inside this bot's workspace with headless Firefox and return the image directly in chat. Use this for explicit screenshot requests instead of desktop clicks or showScreen. Persistent memory is available only through getMemory and setMemory.",
      inputSchema: z.object({ url: screenshotTargetSchema }),
      execute: async ({ url }) =>
        withSandbox(sandboxId, async (sandbox) => {
          const firefox = await ensureFirefoxExecutable(sandbox)
          if (!firefox.success) return firefox
          const webDriver = await ensureFirefoxWebDriver(sandbox)
          if (!webDriver.success) return webDriver

          const remotePath = `/tmp/teammates-firefox-${randomUUID()}.jpg`
          const remoteScriptPath = `/tmp/teammates-firefox-${randomUUID()}.py`
          const localDirectory = await mkdtemp(
            join(tmpdir(), "teammates-daytona-screenshot-")
          )
          const localPath = join(localDirectory, "capture.png")
          try {
            await sandbox.fs.writeText(
              remoteScriptPath,
              createFirefoxScreenshotScript(),
              {
                atomic: true,
              }
            )
            const capture = await sandbox.process.run(
              {
                argv: [
                  FIREFOX_AUTOMATION_PYTHON,
                  remoteScriptPath,
                  url,
                  remotePath,
                ],
              },
              { timeoutSeconds: 90, executionTimeoutSeconds: 90 }
            )
            if (capture.exitCode !== 0) {
              return {
                success: false,
                error: "Firefox could not finish the webpage screenshot.",
                details: limited(capture.output),
              }
            }

            await sandbox.fs.downloadFile(remotePath, localPath)
            const screenshotStats = await stat(localPath)
            if (screenshotStats.size === 0) {
              return {
                success: false,
                error: "Firefox returned an empty webpage screenshot.",
                details: "",
              }
            }
            if (screenshotStats.size > MAX_SCREENSHOT_SIZE_BYTES) {
              return {
                success: false,
                error: "The webpage screenshot is too large to send in chat.",
                details: `Screenshot size: ${screenshotStats.size} bytes.`,
              }
            }

            return {
              success: true,
              screenshot: (await readFile(localPath)).toString("base64"),
              mediaType: "image/jpeg" as const,
              purpose: "user-requested" as const,
            }
          } catch (error) {
            return {
              success: false,
              error: "Firefox could not capture the requested webpage.",
              details: limited(
                error instanceof Error ? error.message : String(error)
              ),
            }
          } finally {
            try {
              await sandbox.fs.remove(remotePath)
            } catch {
              // The screenshot may not have been created.
            }
            try {
              await sandbox.fs.remove(`${remotePath}.png`)
            } catch {
              // The temporary source screenshot may not have been created.
            }
            try {
              await sandbox.fs.remove(remoteScriptPath)
            } catch {
              // The script may not have been written.
            }
            try {
              await unlink(localPath)
            } catch {
              // The download may not have been created.
            }
            try {
              await rmdir(localDirectory)
            } catch {
              // Keep cleanup best-effort without removing any other files.
            }
          }
        }),
      toModelOutput: ({ output }) =>
        output.success && output.screenshot
          ? imageOutput(output.screenshot)
          : { type: "json" as const, value: output },
    }),
    bash: tool({
      description:
        "Run a bash command inside this chat's isolated Daytona sandbox. Persistent memory is only accessible through getMemory and setMemory, so do not use bash to inspect or change MEMORY.md. For visual browsing, use the dedicated openFirefox tool instead of trying to launch the browser through a shell command.",
      inputSchema: z.object({ command: z.string().min(1).max(10_000) }),
      execute: async ({ command }) => {
        if (/memory\.md/i.test(command)) {
          return {
            output:
              "Persistent memory must be accessed with the dedicated getMemory or setMemory tool.",
            exitCode: null,
          }
        }
        return withSandbox(sandboxId, async (sandbox) => {
          const result = await sandbox.process.run(command, {
            timeoutSeconds: 35,
            executionTimeoutSeconds: 30,
          })
          return {
            output: limited(result.output),
            exitCode: result.exitCode ?? null,
          }
        })
      },
    }),
    readFile: tool({
      description:
        "Read a UTF-8 text file from the sandbox. Use an absolute path. Use getMemory to read MEMORY.md; do not read that file directly.",
      inputSchema: z.object({ path: z.string().min(1).max(2_000) }),
      execute: async ({ path }) =>
        isBotMemoryPath(path)
          ? "Persistent memory must be read with the dedicated getMemory tool."
          : withSandbox(sandboxId, async (sandbox) =>
              limited(
                await sandbox.fs.readText(path, {
                  maxResponseBytes: MAX_TEXT_SIZE,
                })
              )
            ),
    }),
    writeFile: tool({
      description:
        "Write UTF-8 text to a file in the sandbox. Use an absolute path. Use setMemory to update MEMORY.md; do not write that file directly.",
      inputSchema: z.object({
        path: z.string().min(1).max(2_000),
        content: z.string().max(MAX_TEXT_SIZE),
      }),
      execute: async ({ path, content }) =>
        isBotMemoryPath(path)
          ? "Persistent memory must be updated with the dedicated setMemory tool."
          : withSandbox(sandboxId, async (sandbox) => {
              await sandbox.fs.writeText(path, content, { atomic: true })
              return `Wrote ${content.length} characters to ${path}.`
            }),
    }),
    getMemory: tool({
      description:
        "Read this bot's complete persistent memory. Use it when the user asks what you remember or before updating memory, so you preserve existing useful notes. This bot's memory is available in direct and group chats.",
      inputSchema: z.object({}),
      execute: async () =>
        withSandbox(sandboxId, async (sandbox) =>
          (
            await sandbox.fs.readText(BOT_MEMORY_PATH, {
              maxResponseBytes: MAX_BOT_MEMORY_BYTES,
            })
          ).slice(0, MAX_BOT_MEMORY_CHARS)
        ),
    }),
    setMemory: tool({
      description:
        "Replace this bot's complete persistent memory with the supplied updated notes. Preserve useful existing notes; store only durable preferences or ongoing context the user wants remembered. Never store passwords, credentials, or sensitive personal details. Use this instead of writeFile for MEMORY.md. This bot's memory is available in direct and group chats.",
      inputSchema: z.object({ content: botMemoryContentSchema }),
      execute: async ({ content }) =>
        withSandbox(sandboxId, async (sandbox) => {
          await sandbox.fs.writeText(BOT_MEMORY_PATH, content, {
            atomic: true,
          })
          return "Persistent memory updated."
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
      description:
        "Click the sandbox desktop at screenshot coordinates (x 0-1279, y 0-719). Inspect the latest screenshot first; the desktop is 1280x720.",
      inputSchema: z.object({
        x: z
          .number()
          .int()
          .min(0)
          .max(SCREEN_WIDTH - 1),
        y: z
          .number()
          .int()
          .min(0)
          .max(SCREEN_HEIGHT - 1),
        button: z.enum(["left", "right", "middle"]).default("left"),
        double: z.boolean().default(false),
      }),
      execute: async (input) =>
        withSandbox(sandboxId, async (sandbox) => {
          await ensureBotDesktopReady(sandbox)
          return sandbox.computerUse.mouse.click(input)
        }),
    }),
    mouseMove: tool({
      description:
        "Move the pointer using screenshot coordinates (x 0-1279, y 0-719). Inspect the latest screenshot first; the desktop is 1280x720.",
      inputSchema: z.object({
        x: z
          .number()
          .int()
          .min(0)
          .max(SCREEN_WIDTH - 1),
        y: z
          .number()
          .int()
          .min(0)
          .max(SCREEN_HEIGHT - 1),
      }),
      execute: async (input) =>
        withSandbox(sandboxId, async (sandbox) => {
          await ensureBotDesktopReady(sandbox)
          return sandbox.computerUse.mouse.move(input)
        }),
    }),
    mouseScroll: tool({
      description:
        "Scroll the sandbox desktop at screenshot coordinates (x 0-1279, y 0-719). Inspect the latest screenshot first; the desktop is 1280x720.",
      inputSchema: z.object({
        x: z
          .number()
          .int()
          .min(0)
          .max(SCREEN_WIDTH - 1),
        y: z
          .number()
          .int()
          .min(0)
          .max(SCREEN_HEIGHT - 1),
        direction: z.enum(["up", "down"]),
        amount: z.number().int().min(1).max(20).default(3),
      }),
      execute: async (input) =>
        withSandbox(sandboxId, async (sandbox) => {
          await ensureBotDesktopReady(sandbox)
          return sandbox.computerUse.mouse.scroll(input)
        }),
    }),
    keyboardType: tool({
      description: "Type text into the focused sandbox desktop application.",
      inputSchema: z.object({ text: z.string().max(MAX_KEYBOARD_TEXT_LENGTH) }),
      execute: async ({ text }) =>
        withSandbox(sandboxId, async (sandbox) => {
          await ensureBotDesktopReady(sandbox)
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
          await ensureBotDesktopReady(sandbox)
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
          await ensureBotDesktopReady(sandbox)
          return captureDesktopScreenshot(sandbox)
        }),
      toModelOutput: ({ output }) =>
        output.success
          ? imageOutput(output.screenshot)
          : { type: "json" as const, value: output },
    }),
    showScreen: tool({
      description:
        "Capture and show the current sandbox desktop to the user when they request a screenshot, including a website displayed in Firefox.",
      inputSchema: z.object({}),
      execute: async () =>
        withSandbox(sandboxId, async (sandbox) => {
          await ensureBotDesktopReady(sandbox)
          return captureDesktopScreenshot(sandbox)
        }),
      toModelOutput: ({ output }) =>
        output.success
          ? imageOutput(output.screenshot)
          : { type: "json" as const, value: output },
    }),
  }

  return tools
}
