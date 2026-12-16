type ChatMessage = { role: string; content: unknown }
type ToolResult = { toolName: string; output: unknown }
type BrowserStep = { toolResults?: ToolResult[] }

export type BrowserToolName =
  | "openFirefox"
  | "captureFirefoxScreenshot"
  | "showScreen"
export type BrowserStepPolicy =
  | { toolName: BrowserToolName }
  | { activeTools: [] }

export function getBrowserStepPolicy(
  stepNumber: number,
  messages: ChatMessage[],
  steps: BrowserStep[] = []
): BrowserStepPolicy | undefined {
  const text = getLastUserMessageText(messages)
  if (!text || !shouldUseBrowser(text)) return undefined

  if (stepNumber === 0) {
    return {
      toolName: requestsScreenshot(text)
        ? "captureFirefoxScreenshot"
        : "openFirefox",
    }
  }

  if (requestsScreenshot(text) && stepNumber >= 1) return { activeTools: [] }

  if (stepNumber === 1) {
    const launchResult = steps[0]?.toolResults?.find(
      ({ toolName }) => toolName === "openFirefox"
    )
    const launchSucceeded =
      typeof launchResult?.output === "object" &&
      launchResult.output !== null &&
      "success" in launchResult.output &&
      launchResult.output.success === true

    if (!launchSucceeded) return { activeTools: [] }
  }

  return undefined
}

function getLastUserMessageText(messages: ChatMessage[]): string {
  const message = [...messages].reverse().find(({ role }) => role === "user")
  if (!message) return ""

  if (typeof message.content === "string") return message.content
  if (!Array.isArray(message.content)) return ""

  return message.content
    .filter(
      (part): part is { type: "text"; text: string } =>
        typeof part === "object" &&
        part !== null &&
        "type" in part &&
        part.type === "text" &&
        "text" in part &&
        typeof part.text === "string"
    )
    .map(({ text }) => text)
    .join(" ")
}

function shouldUseBrowser(text: string): boolean {
  return (
    /\b(?:browser|firefox|youtube|website|web page|webpage)\b|\bsearch\b.{0,40}\b(?:web|online|internet)\b/i.test(
      text
    ) || requestsScreenshot(text)
  )
}

function requestsScreenshot(text: string): boolean {
  return /\b(?:screenshots?|screen\s*shots?|capture\s+(?:the\s+)?screen|take\s+(?:a\s+)?screenshot|send\s+(?:me\s+)?(?:the\s+)?screenshot)\b/i.test(
    text
  )
}
