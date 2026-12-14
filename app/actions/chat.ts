"use server"

import { auth as triggerAuth } from "@trigger.dev/sdk"
import { chat, defaultStorage } from "@trigger.dev/sdk/ai"
import { auth as clerkAuth } from "@clerk/nextjs/server"
import { notFound } from "next/navigation"

import { getChatById } from "@/queries/chats"

const startSession = chat.createStartSessionAction("teammates-chat")
const loadTranscript = chat.createLoadTranscriptAction(defaultStorage)

async function requireChatAccess(chatId: string) {
  await clerkAuth.protect()

  if (!(await getChatById(chatId))) notFound()
}

export async function startChatSession({ chatId }: { chatId: string }) {
  await requireChatAccess(chatId)
  return startSession({ chatId })
}

export async function mintChatAccessToken(chatId: string) {
  await requireChatAccess(chatId)

  return triggerAuth.createPublicToken({
    scopes: { read: { sessions: chatId }, write: { sessions: chatId } },
    expirationTime: "1h",
  })
}

export async function loadChatTranscript({ chatId }: { chatId: string }) {
  await requireChatAccess(chatId)
  return loadTranscript({ chatId })
}
