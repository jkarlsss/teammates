import { google } from "@ai-sdk/google"
import { chat } from "@trigger.dev/sdk/ai"

export const teammatesChat = chat.agent({
  id: "teammates-chat",
  run: async ({ messages, signal, streamText }) =>
    streamText({
      model: google("gemini-3.1-flash-lite"),
      messages,
      abortSignal: signal,
    }),
})
