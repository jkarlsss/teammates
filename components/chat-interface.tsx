"use client"

import { useChat } from "@ai-sdk/react"
import {
  useLoadTranscript,
  useTriggerChatTransport,
} from "@trigger.dev/sdk/chat/react"
import type { ToolUIPart, UIMessage } from "ai"
import Image from "next/image"
import { AlertCircle } from "lucide-react"
import { useState } from "react"

import {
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
  MessageContent,
  MessageResponse,
} from "@/components/ai-elements/message"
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
  PromptInputSubmit,
  PromptInputTextarea,
} from "@/components/ai-elements/prompt-input"

export function ChatInterface({ chatId }: { chatId: string }) {
  const transport = useTriggerChatTransport<typeof teammatesChat>({
    task: "teammates-chat",
    accessToken: ({ chatId: sessionChatId }) =>
      mintChatAccessToken(sessionChatId),
    startSession: ({ chatId: sessionChatId }) =>
      startChatSession({ chatId: sessionChatId }),
  })
  const { messages: initialMessages, isLoading } = useLoadTranscript(
    chatId,
    loadChatTranscript,
    { transport }
  )

  if (isLoading) return null

  return (
    <ChatConversation
      chatId={chatId}
      initialMessages={initialMessages}
      transport={transport}
    />
  )
}

function ChatConversation({
  chatId,
  initialMessages,
  transport,
}: {
  chatId: string
  initialMessages: UIMessage[]
  transport: ReturnType<typeof useTriggerChatTransport>
}) {
  const { messages, sendMessage, status, error, stop } = useChat({
    id: chatId,
    messages: initialMessages,
    transport,
    resume: initialMessages.length > 0,
  })
  const [input, setInput] = useState("")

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
            messages.map((message) => (
              <Message from={message.role} key={message.id}>
                <MessageContent>
                  {message.parts.map((part, index) => {
                    if (part.type === "text") {
                      return (
                        <MessageResponse key={`${message.id}-${index}`}>
                          {part.text}
                        </MessageResponse>
                      )
                    }

                    if (!part.type.startsWith("tool-")) return null

                    const toolPart = part as ToolPart
                    if (toolPart.type === "tool-viewScreen") return null

                    const screenOutput =
                      toolPart.type === "tool-showScreen" &&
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
                        key={`${message.id}-${index}`}
                        defaultOpen={Boolean(screenOutput)}
                      >
                        {header}
                        <ToolContent>
                          <ToolInput input={toolPart.input} />
                          {screenOutput ? (
                            <div className="overflow-hidden rounded-md border bg-muted">
                              <Image
                                src={`data:image/png;base64,${screenOutput}`}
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
                  })}
                </MessageContent>
              </Message>
            ))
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
            await sendMessage({ text })
            setInput("")
          }}
        >
          <PromptInputTextarea
            value={input}
            onChange={(event) => setInput(event.currentTarget.value)}
            placeholder="Message..."
            aria-label="Message"
          />
          <div className="flex justify-end p-2 pt-0">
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
