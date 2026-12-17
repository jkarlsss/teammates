import { posix } from "node:path"
import { z } from "zod"

export const BOT_MEMORY_PATH = "/home/daytona/workspace/MEMORY.md"
export const MAX_BOT_MEMORY_BYTES = 100_000
export const MAX_BOT_MEMORY_CHARS = 20_000

export const botMemoryContentSchema = z.string().max(MAX_BOT_MEMORY_CHARS)

export function isBotMemoryPath(path: string): boolean {
  return posix.resolve(path) === posix.resolve(BOT_MEMORY_PATH)
}
