import assert from "node:assert/strict"

import { getBrowserStepPolicy } from "../trigger/chat-routing.js"

const screenshotRequest = [
  {
    role: "user",
    content: "Search about Elon Musk on YouTube and take a screenshot.",
  },
]

assert.deepEqual(getBrowserStepPolicy(0, screenshotRequest), {
  toolName: "captureFirefoxScreenshot",
})
assert.deepEqual(getBrowserStepPolicy(1, screenshotRequest), { activeTools: [] })
assert.deepEqual(
  getBrowserStepPolicy(2, screenshotRequest),
  { activeTools: [] }
)

assert.equal(
  getBrowserStepPolicy(1, [
    { role: "user", content: "Search for recent news about Daytona online." },
  ], [
    { toolResults: [{ toolName: "openFirefox", output: { success: true } }] },
  ]),
  undefined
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
  { toolName: "captureFirefoxScreenshot" }
)

console.log("Daytona screenshot routing checks passed.")
