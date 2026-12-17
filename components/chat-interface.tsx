"use client"

import { useChat } from "@ai-sdk/react"
import {
  useLoadTranscript,
  useTriggerChatTransport,
} from "@trigger.dev/sdk/chat/react"
import type { ToolUIPart, UIMessage } from "ai"
import Image from "next/image"
import { AlertCircle, Check, ChevronDown } from "lucide-react"
import { useEffect, useState } from "react"
import { useReducedMotion } from "motion/react"

import {
  canUseChat,
  loadChatTranscript,
  mintChatAccessToken,
  startChatSession,
} from "@/app/actions/chat"
import type { teammatesChat } from "@/trigger/chat"
import {
  Conversation,
  ConversationContent,
  ConversationEmptyState,
  ConversationScrollButton,
} from "@/components/ai-elements/conversation"
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageResponse,
} from "@/components/ai-elements/message"
import { ChatAvatar } from "@/components/chat-avatar"
import { Shimmer } from "@/components/ai-elements/shimmer"
import { usePlanUpgradeToast } from "@/components/plan-upgrade-toast"
import { Badge } from "@/components/ui/badge"
import {
  Tool,
  ToolContent,
  ToolHeader,
  ToolInput,
  ToolOutput,
  type ToolPart,
} from "@/components/ai-elements/tool"
import {
  PromptInput,
  PromptInputActionMenu,
  PromptInputActionMenuContent,
  PromptInputActionMenuItem,
  PromptInputActionMenuTrigger,
  PromptInputSubmit,
  PromptInputTextarea,
} from "@/components/ai-elements/prompt-input"
import { Skeleton } from "@/components/ui/skeleton"

export function ChatInterface({
  chatId,
  kind = "direct",
  members = [],
}: {
  chatId: string
  kind?: "direct" | "group"
  members?: { id: string; name: string; avatar: string }[]
}) {
  const showPlanUpgradeToast = usePlanUpgradeToast()
  const [hasPaidAccess, setHasPaidAccess] = useState<boolean | null>(null)
  const transport = useTriggerChatTransport<typeof teammatesChat>({
    task: "teammates-chat",
    accessToken: ({ chatId: sessionChatId }) =>
      mintChatAccessToken(sessionChatId),
    startSession: ({ chatId: sessionChatId }) =>
      startChatSession({ chatId: sessionChatId }),
  })
  useEffect(() => {
    let cancelled = false

    canUseChat({ chatId }).then((hasAccess) => {
      if (cancelled) return
      setHasPaidAccess(hasAccess)
      if (!hasAccess) showPlanUpgradeToast()
    })

    return () => {
      cancelled = true
    }
  }, [chatId, showPlanUpgradeToast])
  const { messages: initialMessages, isLoading } = useLoadTranscript(
    hasPaidAccess ? chatId : undefined,
    loadChatTranscript,
    { transport }
  )

  if (hasPaidAccess === null || isLoading) return <ChatLoadingState />

  return (
    <ChatConversation
      chatId={chatId}
      kind={kind}
      members={members}
      initialMessages={initialMessages}
      transport={transport}
      hasPaidAccess={hasPaidAccess}
    />
  )
}

const thinkingStatuses = [
  "Thinking",
  "Reasoning",
  "Planning",
  "Analyzing",
  "Considering",
  "Processing",
  "Composing",
  "Preparing",
  "Reviewing",
  "Formulating",
  "Responding",
]

function ThinkingIndicator() {
  const [statusIndex, setStatusIndex] = useState(0)
  const prefersReducedMotion = useReducedMotion()
  const status = thinkingStatuses[statusIndex]

  useEffect(() => {
    if (prefersReducedMotion) return

    const interval = window.setInterval(() => {
      setStatusIndex((index) => (index + 1) % thinkingStatuses.length)
    }, 1800)

    return () => window.clearInterval(interval)
  }, [prefersReducedMotion])

  return (
    <span role="status" aria-label="Thinking" className="thinking-status">
      <span aria-hidden="true">
        {prefersReducedMotion ? (
          status
        ) : (
          <Shimmer as="span" duration={1.5}>
            {status}
          </Shimmer>
        )}
      </span>
      <span className="thinking-dots" aria-hidden="true">
        <span>.</span>
        <span>.</span>
        <span>.</span>
      </span>
    </span>
  )
}

function ChatLoadingState() {
  return (
    <section
      aria-busy="true"
      className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col gap-4 overflow-hidden px-4 py-6"
    >
      <p role="status" className="sr-only">
        Loading conversation…
      </p>
      <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col justify-end gap-8 py-4">
        <div aria-hidden="true" className="flex flex-col gap-8">
          <div className="flex justify-end">
            <Skeleton className="h-12 w-2/3 rounded-2xl" />
          </div>
          <div className="flex items-start gap-2">
            <Skeleton className="size-8 shrink-0 rounded-full" />
            <div className="flex w-full max-w-xl flex-col gap-3 pt-1">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-4/5" />
            </div>
          </div>
          <div className="flex justify-end">
            <Skeleton className="h-10 w-1/2 rounded-2xl" />
          </div>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="mx-auto flex w-full max-w-3xl flex-col gap-3 rounded-2xl border bg-background p-3"
      >
        <Skeleton className="h-6 w-2/5" />
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-24 rounded-lg" />
          <Skeleton className="size-8 rounded-lg" />
        </div>
      </div>
    </section>
  )
}

function ChatConversation({
  chatId,
  initialMessages,
  transport,
  kind,
  members,
  hasPaidAccess,
}: {
  chatId: string
  initialMessages: UIMessage[]
  transport: ReturnType<typeof useTriggerChatTransport>
  kind: "direct" | "group"
  members: { id: string; name: string; avatar: string }[]
  hasPaidAccess: boolean | null
}) {
  const showPlanUpgradeToast = usePlanUpgradeToast()
  const { messages, sendMessage, status, error, stop } = useChat({
    id: chatId,
    messages: initialMessages,
    transport,
    resume: initialMessages.length > 0,
  })
  useEffect(() => {
    if (error?.message.includes("PAID_PLAN_REQUIRED")) {
      showPlanUpgradeToast()
    }
  }, [error, showPlanUpgradeToast])
  const [input, setInput] = useState("")
  const [selectedBotId, setSelectedBotId] = useState(members[0]?.id ?? "")
  const selectedBot =
    members.find((member) => member.id === selectedBotId) ?? members[0]
  const hasPendingAssistantMessage = messages.some(
    (message) => message.role === "assistant" && message.parts.length === 0
  )
  const latestAssistantMessageId = [...messages]
    .reverse()
    .find((message) => message.role === "assistant")?.id
  let activeBotId = members[0]?.id

  return (
    <section className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col gap-4 overflow-hidden px-4 py-6">
      <Conversation className="min-h-0 flex-1">
        <ConversationContent className="mx-auto w-full max-w-3xl gap-6 px-0 py-4">
          {messages.length === 0 ? (
            <ConversationEmptyState
              title="Start a conversation"
              description="Ask a question to get started."
            />
          ) : (
            messages.map((message) => {
              const metadata = message.metadata as
                { botId?: unknown } | undefined
              if (
                message.role === "user" &&
                typeof metadata?.botId === "string" &&
                members.some((member) => member.id === metadata.botId)
              ) {
                activeBotId = metadata.botId
              }

              const respondingBot =
                members.find((member) => member.id === activeBotId) ??
                members[0]
              const addressedBotId =
                message.role === "user" && typeof metadata?.botId === "string"
                  ? metadata.botId
                  : undefined
              const addressedBot =
                kind === "group"
                  ? members.find((member) => member.id === addressedBotId)
                  : undefined
              const firstTextPartIndex = message.parts.findIndex(
                (part) => part.type === "text"
              )
              const showBotAvatar = message.role === "assistant"
              const showThinkingIndicator =
                status === "submitted" &&
                message.role === "assistant" &&
                message.parts.length === 0

              return (
                <Message
                  from={message.role}
                  key={message.id}
                  className={
                    showBotAvatar
                      ? `flex-row gap-2 ${showThinkingIndicator ? "items-center" : "items-start"}`
                      : undefined
                  }
                >
                  {showBotAvatar && (
                    <MessageAvatar
                      aria-hidden="true"
                      className={showThinkingIndicator ? "mt-0" : undefined}
                    >
                      <ChatAvatar
                        seed={respondingBot?.avatar ?? chatId}
                        animated={showThinkingIndicator}
                        className="size-full"
                      />
                    </MessageAvatar>
                  )}
                  <MessageContent>
                    {showThinkingIndicator ? (
                      <ThinkingIndicator />
                    ) : (
                      message.parts.map((part, index) => {
                        if (part.type === "text") {
                          const textResponse = (
                            <MessageResponse
                              key={`${message.id}-${index}`}
                              animated={{
                                animation: "fadeIn",
                                duration: 160,
                                sep: "word",
                              }}
                              isAnimating={
                                status === "streaming" &&
                                message.id === latestAssistantMessageId
                              }
                              className={
                                addressedBot
                                  ? "w-auto min-w-0 flex-1 [&>p]:m-0 [&>p]:inline"
                                  : undefined
                              }
                            >
                              {part.text}
                            </MessageResponse>
                          )

                          if (addressedBot && index === firstTextPartIndex) {
                            return (
                              <div
                                key={`${message.id}-${index}-addressed-bot`}
                                className="flex max-w-full flex-wrap items-center gap-2"
                              >
                                <Badge
                                  variant="outline"
                                  className="h-6 shrink-0 gap-1.5 border-muted-foreground/20 bg-background/50 px-1.5 text-xs font-normal"
                                >
                                  <ChatAvatar
                                    seed={addressedBot.avatar}
                                    className="size-4"
                                  />
                                  {addressedBot.name}
                                </Badge>
                                {textResponse}
                              </div>
                            )
                          }

                          return textResponse
                        }

                        if (!part.type.startsWith("tool-")) return null

                        const toolPart = part as ToolPart
                        if (toolPart.type === "tool-viewScreen") return null

                        const screenOutput =
                          (toolPart.type === "tool-showScreen" ||
                            toolPart.type ===
                              "tool-captureFirefoxScreenshot") &&
                          toolPart.state === "output-available" &&
                          typeof toolPart.output === "object" &&
                          toolPart.output !== null &&
                          "screenshot" in toolPart.output
                            ? toolPart.output.screenshot
                            : null
                        const header =
                          toolPart.type === "dynamic-tool" ? (
                            <ToolHeader
                              type="dynamic-tool"
                              toolName={toolPart.toolName}
                              state={toolPart.state}
                              title={getToolTitle(toolPart.type)}
                            />
                          ) : (
                            <ToolHeader
                              type={toolPart.type as ToolUIPart["type"]}
                              state={toolPart.state}
                              title={getToolTitle(toolPart.type)}
                            />
                          )

                        return (
                          <Tool
                            key={`${message.id}-${index}-${screenOutput ? "screenshot" : "pending"}`}
                            defaultOpen={Boolean(screenOutput)}
                          >
                            {header}
                            <ToolContent>
                              <ToolInput input={toolPart.input} />
                              {screenOutput ? (
                                <div className="overflow-hidden rounded-md border bg-muted">
                                  <Image
                                    src={`data:image/jpeg;base64,${screenOutput}`}
                                    alt="Screenshot of the sandbox screen"
                                    width={960}
                                    height={540}
                                    unoptimized
                                    className="h-auto max-h-[32rem] w-full object-contain"
                                  />
                                </div>
                              ) : (
                                <ToolOutput
                                  output={toolPart.output}
                                  errorText={toolPart.errorText}
                                />
                              )}
                            </ToolContent>
                          </Tool>
                        )
                      })
                    )}
                  </MessageContent>
                </Message>
              )
            })
          )}
          {status === "submitted" && !hasPendingAssistantMessage && (
            <Message from="assistant" className="flex-row items-center gap-2">
              <MessageAvatar aria-hidden="true" className="mt-0">
                <ChatAvatar
                  seed={
                    members.find((member) => member.id === activeBotId)
                      ?.avatar ?? chatId
                  }
                  animated
                  className="size-full"
                />
              </MessageAvatar>
              <MessageContent>
                <ThinkingIndicator />
              </MessageContent>
            </Message>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <div className="mx-auto w-full max-w-3xl">
        {error && (
          <p
            role="alert"
            className="mb-2 flex items-center gap-2 text-sm text-destructive"
          >
            <AlertCircle className="size-4" />
            The response failed. Please try again.
          </p>
        )}
        <PromptInput
          className="bg-background"
          onSubmit={async ({ text }) => {
            if (!text.trim() || status !== "ready") return
            if (hasPaidAccess !== true) {
              if (hasPaidAccess === false) showPlanUpgradeToast()
              return
            }
            if (!(await canUseChat({ chatId }))) {
              showPlanUpgradeToast()
              return
            }
            const botMetadata =
              kind === "group" && selectedBot
                ? { botId: selectedBot.id }
                : undefined
            await sendMessage(
              { text, metadata: botMetadata },
              botMetadata ? { metadata: botMetadata } : undefined
            )
            setInput("")
          }}
        >
          <PromptInputTextarea
            value={input}
            onChange={(event) => setInput(event.currentTarget.value)}
            placeholder="Message..."
            aria-label="Message"
          />
          <div className="flex items-center justify-between p-2 pt-0">
            {kind === "group" && selectedBot && (
              <PromptInputActionMenu>
                <PromptInputActionMenuTrigger
                  variant="ghost"
                  className="h-8 gap-2 px-2"
                >
                  <span className="truncate">{selectedBot.name}</span>
                  <ChevronDown />
                </PromptInputActionMenuTrigger>
                <PromptInputActionMenuContent>
                  {members.map((member) => (
                    <PromptInputActionMenuItem
                      key={member.id}
                      onClick={() => setSelectedBotId(member.id)}
                    >
                      <span className="flex-1">{member.name}</span>
                      {selectedBot.id === member.id && <Check />}
                    </PromptInputActionMenuItem>
                  ))}
                </PromptInputActionMenuContent>
              </PromptInputActionMenu>
            )}
            <PromptInputSubmit
              status={status}
              onStop={stop}
              disabled={status === "ready" && !input.trim()}
            />
          </div>
        </PromptInput>
      </div>
    </section>
  )
}

function getToolTitle(type: ToolPart["type"]): string {
  const titles: Record<string, string> = {
    "tool-openFirefox": "Open Firefox",
    "tool-captureFirefoxScreenshot": "Webpage screenshot",
    "tool-bash": "Run command",
    "tool-readFile": "Read file",
    "tool-writeFile": "Write file",
    "tool-listFiles": "List files",
    "tool-mouseClick": "Click",
    "tool-mouseMove": "Move pointer",
    "tool-mouseScroll": "Scroll",
    "tool-keyboardType": "Type text",
    "tool-keyboardPress": "Press key",
    "tool-showScreen": "Screen shown",
  }

  return titles[type] ?? type.replace(/^tool-/, "")
}
