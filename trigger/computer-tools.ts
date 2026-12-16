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
} from "@/lib/daytona-browser"
import { ensureBotDesktopReady, getOrCreateBotSandbox } from "@/lib/daytona"
import { db } from "@/lib/db"
import { bots, chatMembers, chats } from "@/lib/db/schema"

const MAX_TEXT_SIZE = 100_000
const MAX_TOOL_OUTPUT = 20_000
const MAX_SCREENSHOT_SIZE_BYTES = 4_000_000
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

async function getBotSandboxId(
  chatId: string,
  selectedBotId?: string
): Promise<string> {
  const members = await db
    .select({ id: bots.id, sandboxId: bots.sandboxId })
    .from(chats)
    .innerJoin(chatMembers, eq(chatMembers.chatId, chats.id))
    .innerJoin(bots, eq(bots.id, chatMembers.botId))
    .where(eq(chats.id, chatId))
  const bot =
    members.find((member) => member.id === selectedBotId) ?? members[0]

  if (!bot) throw new Error("This chat has no computer sandbox.")

  const daytona = new Daytona()
  try {
    const sandbox = await getOrCreateBotSandbox(daytona, bot.id, bot.sandboxId)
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

export async function getComputerTools(chatId: string, selectedBotId?: string) {
  const sandboxId = await getBotSandboxId(chatId, selectedBotId)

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
                error: "Firefox did not stay running to open the requested page.",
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
        "Capture a webpage screenshot with headless Firefox and return the image directly in chat. Use this for explicit screenshot requests instead of desktop clicks or showScreen.",
      inputSchema: z.object({ url: webUrlSchema }),
      execute: async ({ url }) =>
        withSandbox(sandboxId, async (sandbox) => {
          const firefox = await ensureFirefoxExecutable(sandbox)
          if (!firefox.success) return firefox
          const webDriver = await ensureFirefoxWebDriver(sandbox)
          if (!webDriver.success) return webDriver

          const remotePath = `/tmp/teammates-firefox-${randomUUID()}.png`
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
        "Run a bash command inside this chat's isolated Daytona sandbox. For visual browsing, use the dedicated openFirefox tool instead of trying to launch the browser through a shell command.",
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
      description:
        "Click the sandbox desktop at screenshot coordinates (x 0-1279, y 0-719). Inspect the latest screenshot first; the desktop is 1280x720.",
      inputSchema: z.object({
        x: z.number().int().min(0).max(SCREEN_WIDTH - 1),
        y: z.number().int().min(0).max(SCREEN_HEIGHT - 1),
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
        x: z.number().int().min(0).max(SCREEN_WIDTH - 1),
        y: z.number().int().min(0).max(SCREEN_HEIGHT - 1),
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
        x: z.number().int().min(0).max(SCREEN_WIDTH - 1),
        y: z.number().int().min(0).max(SCREEN_HEIGHT - 1),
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
      inputSchema: z.object({ text: z.string().max(5_000) }),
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
        "Capture and show the current sandbox desktop to the user when they request a screenshot, including a website displayed in Firefox.",
      inputSchema: z.object({}),
      execute: async () =>
        withSandbox(sandboxId, async (sandbox) => {
          await ensureBotDesktopReady(sandbox)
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
