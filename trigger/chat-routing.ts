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
  | { disableTool: "openFirefox" }

export const MAX_CHAT_STEPS = 12

export function isFinalChatStep(stepNumber: number): boolean {
  return stepNumber >= MAX_CHAT_STEPS - 1
}

export function resolveGroupChatId(
  chatId: string,
  requestedGroupChatId?: string
): string {
  if (!requestedGroupChatId || requestedGroupChatId === chatId) return chatId

  const handoffPrefix = `handoff-${requestedGroupChatId}-`
  const handoffId = chatId.startsWith(handoffPrefix)
    ? chatId.slice(handoffPrefix.length)
    : ""

  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    handoffId
  )
    ? requestedGroupChatId
    : chatId
}

export function getBrowserStepPolicy(
  stepNumber: number,
  messages: ChatMessage[],
  steps: BrowserStep[] = []
): BrowserStepPolicy | undefined {
  const text = stripQuotedText(getLastUserMessageText(messages))
  if (!text) return undefined
  if (explicitlyDeclinesBrowser(text)) return undefined

  const browserLaunchSucceeded = steps.some((step) =>
    step.toolResults?.some(
      ({ toolName, output }) =>
        toolName === "openFirefox" &&
        typeof output === "object" &&
        output !== null &&
        "success" in output &&
        output.success === true
    )
  )

  if (stepNumber >= 1 && browserLaunchSucceeded) {
    return { disableTool: "openFirefox" }
  }

  if (!shouldUseBrowser(text)) return undefined

  if (stepNumber === 0) {
    if (
      requestsWebpageScreenshot(text) &&
      !hasExplicitScreenshotTarget(text)
    ) {
      return { activeTools: [] }
    }

    if (!requestsScreenshot(text) && !hasExplicitBrowserTarget(text)) {
      return { activeTools: [] }
    }

    return {
      toolName: requestsWebpageScreenshot(text)
        ? "captureFirefoxScreenshot"
        : requestsScreenshot(text)
          ? "showScreen"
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
    (/\b(?:open|launch|visit|go to|navigate|browse|search)\b/i.test(text) &&
      (/\b(?:browser|firefox|google|web|youtube|website|web page|webpage|online|internet)\b/i.test(
        text
      ) ||
        hasWebAddress(text))) ||
    requestsScreenshot(text)
  )
}

function requestsScreenshot(text: string): boolean {
  const screenshotRequest =
    /\b(?:screenshots?|screen\s*shots?|capture\s+(?:the\s+)?screen|take\s+(?:a\s+)?screenshot|send\s+(?:me\s+)?(?:the\s+)?screenshot)\b/i
  const screenshotDecline =
    /\b(?:do\s+not|don't|never|without)\s+(?:(?:take|send|capture|include|show)(?:\s+(?:or|and))?\s+){0,2}(?:a\s+)?(?:screenshot|screen\s*shot)\b/i

  return screenshotRequest.test(text) && !screenshotDecline.test(text)
}

function explicitlyDeclinesBrowser(text: string): boolean {
  return /\b(?:do\s+not|don't|never|without)\s+(?:(?:access|use|open|visit|browse|search|interact\s+with)\s+)?(?:the\s+)?(?:internet|web|browser|firefox|desktop|website|webpage|web\s+page)\b/i.test(
    text
  )
}

function stripQuotedText(text: string): string {
  return text.replace(/"[^"\n]*"|“[^”\n]*”|‘[^’\n]*’/g, " ")
}

function requestsWebpageScreenshot(text: string): boolean {
  return (
    requestsScreenshot(text) &&
    (/\b(?:webpage|website|web\s+page|site|url|youtube|browser|firefox|google|wikipedia|github)\b/i.test(
      text
    ) ||
      hasWebAddress(text))
  )
}

function hasExplicitScreenshotTarget(text: string): boolean {
  return hasWebAddress(text) || /\b(?:google|youtube|wikipedia|github)\b/i.test(text)
}

function hasExplicitBrowserTarget(text: string): boolean {
  if (/\bsearch\b/i.test(text)) {
    return (
      hasWebAddress(text) ||
      /\bsearch\b.{0,60}\b(?:for|about)\b.{1,120}/i.test(text)
    )
  }

  return (
    hasWebAddress(text) ||
    /\b(?:google|youtube|wikipedia|github)\b/i.test(text)
  )
}

function hasWebAddress(text: string): boolean {
  return /https?:\/\/|file:\/\/\/|www\.|\b[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.[a-z]{2,}\b/i.test(
    text
  )
}
