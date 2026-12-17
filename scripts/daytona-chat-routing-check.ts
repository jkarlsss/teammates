import assert from "node:assert/strict"

import {
  getBrowserStepPolicy,
  isFinalChatStep,
  resolveGroupChatId,
} from "../trigger/chat-routing.js"
import {
  createFirefoxScreenshotScript,
  isFirefoxScreenshotTarget,
} from "../lib/daytona-browser.js"

const screenshotRequest = [
  {
    role: "user",
    content: "Search about Elon Musk on YouTube and take a screenshot.",
  },
]

assert.deepEqual(getBrowserStepPolicy(0, screenshotRequest), {
  toolName: "captureFirefoxScreenshot",
})
assert.equal(
  getBrowserStepPolicy(0, [
    { role: "user", content: "Can you help me with Firefox?" },
  ]),
  undefined
)
assert.equal(
  getBrowserStepPolicy(0, [
    { role: "user", content: "I need help with a website." },
  ]),
  undefined
)
assert.deepEqual(getBrowserStepPolicy(1, screenshotRequest), { activeTools: [] })
assert.deepEqual(
  getBrowserStepPolicy(0, [
    { role: "user", content: "Take a screenshot on your sandbox." },
  ]),
  { toolName: "showScreen" }
)
assert.deepEqual(
  getBrowserStepPolicy(0, [
    { role: "user", content: "Show me a screenshot of https://example.com" },
  ]),
  { toolName: "captureFirefoxScreenshot" }
)
assert.deepEqual(
  getBrowserStepPolicy(0, [
    { role: "user", content: "Take a screenshot of example.com." },
  ]),
  { toolName: "captureFirefoxScreenshot" }
)
assert.deepEqual(
  getBrowserStepPolicy(0, [
    {
      role: "user",
      content:
        "Take a screenshot of file:///home/daytona/workspace/README.md.",
    },
  ]),
  { toolName: "captureFirefoxScreenshot" }
)
assert.deepEqual(
  getBrowserStepPolicy(0, [
    { role: "user", content: "Take a screenshot of a website." },
  ]),
  { activeTools: [] }
)
assert.deepEqual(
  getBrowserStepPolicy(0, [
    { role: "user", content: "Search the web for recent news about Daytona." },
  ]),
  { toolName: "openFirefox" }
)
assert.deepEqual(
  getBrowserStepPolicy(0, [
    { role: "user", content: "Search the web." },
  ]),
  { activeTools: [] }
)
assert.deepEqual(
  getBrowserStepPolicy(0, [
    { role: "user", content: "Visit example.com." },
  ]),
  { toolName: "openFirefox" }
)
assert.deepEqual(
  getBrowserStepPolicy(0, [
    { role: "user", content: "Open the website." },
  ]),
  { activeTools: [] }
)
assert.deepEqual(
  getBrowserStepPolicy(2, screenshotRequest),
  { activeTools: [] }
)

assert.deepEqual(
  getBrowserStepPolicy(1, [
    { role: "user", content: "Search for recent news about Daytona online." },
  ], [
    { toolResults: [{ toolName: "openFirefox", output: { success: true } }] },
  ]),
  { disableTool: "openFirefox" }
)
assert.deepEqual(
  getBrowserStepPolicy(
    3,
    [{ role: "user", content: "Search for recent news about Daytona online." }],
    [{ toolResults: [{ toolName: "openFirefox", output: { success: true } }] }]
  ),
  { disableTool: "openFirefox" }
)
assert.deepEqual(
  getBrowserStepPolicy(
    2,
    [
      {
        role: "user",
        content:
          "find some new ai libraries that is convenient and new trends for programmers or agentic coding.",
      },
    ],
    [{ toolResults: [{ toolName: "openFirefox", output: { success: true } }] }]
  ),
  { disableTool: "openFirefox" }
)

assert.deepEqual(
  getBrowserStepPolicy(
    1,
    [{ role: "user", content: "Open Firefox and search YouTube." }],
    [{ toolResults: [{ toolName: "openFirefox", output: { success: false } }] }]
  ),
  { activeTools: [] }
)

assert.deepEqual(
  getBrowserStepPolicy(0, [
    {
      role: "user",
      content: [
        { type: "text", text: "Open the website and send me a screenshot." },
        { type: "image", image: new Uint8Array([1]) },
      ],
    },
  ]),
  { activeTools: [] }
)

assert.equal(
  isFirefoxScreenshotTarget("file:///home/daytona/workspace/MEMORY.md"),
  true
)
assert.equal(
  isFirefoxScreenshotTarget("file:///etc/passwd"),
  false
)
assert.equal(
  isFirefoxScreenshotTarget(
    "file:///home/daytona/workspace/../etc/passwd"
  ),
  false
)
assert.equal(
  isFirefoxScreenshotTarget(
    "file:///home/daytona/workspace/%2e%2e%2fetc/passwd"
  ),
  false
)
assert.equal(
  isFirefoxScreenshotTarget("https://example.com"),
  true
)
assert.equal(
  isFirefoxScreenshotTarget("javascript:alert(1)"),
  false
)
assert.match(createFirefoxScreenshotScript(), /format='JPEG'/)
assert.match(createFirefoxScreenshotScript(), /<= 700000/)

assert.equal(resolveGroupChatId("group-123", "group-123"), "group-123")
assert.equal(isFinalChatStep(10), false)
assert.equal(isFinalChatStep(11), true)
assert.equal(isFinalChatStep(12), true)
assert.equal(resolveGroupChatId("group-123", "another-group"), "group-123")
assert.equal(
  resolveGroupChatId(
    "handoff-group-123-550e8400-e29b-41d4-a716-446655440000",
    "group-123"
  ),
  "group-123"
)
assert.equal(
  resolveGroupChatId("handoff-group-123-not-a-uuid", "group-123"),
  "handoff-group-123-not-a-uuid"
)

console.log("Daytona screenshot routing checks passed.")
