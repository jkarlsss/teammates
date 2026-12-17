import assert from "node:assert/strict"

import {
  BOT_MEMORY_PATH,
  botMemoryContentSchema,
  isBotMemoryPath,
  MAX_BOT_MEMORY_CHARS,
} from "../lib/bot-memory.js"

assert.equal(isBotMemoryPath(BOT_MEMORY_PATH), true)
assert.equal(
  isBotMemoryPath("/home/daytona/workspace/notes/../MEMORY.md"),
  true
)
assert.equal(isBotMemoryPath("/tmp/MEMORY.md"), false)
assert.equal(isBotMemoryPath(`${BOT_MEMORY_PATH}.backup`), false)

assert.equal(botMemoryContentSchema.safeParse("").success, true)
assert.equal(
  botMemoryContentSchema.safeParse("x".repeat(MAX_BOT_MEMORY_CHARS)).success,
  true
)
assert.equal(
  botMemoryContentSchema.safeParse("x".repeat(MAX_BOT_MEMORY_CHARS + 1))
    .success,
  false
)

console.log("Bot memory checks passed.")
