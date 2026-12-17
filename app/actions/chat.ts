"use server"

import { auth as triggerAuth } from "@trigger.dev/sdk"
import { chat, defaultStorage } from "@trigger.dev/sdk/ai"
import { auth as clerkAuth } from "@clerk/nextjs/server"
import { notFound } from "next/navigation"

import { getChatById } from "@/queries/chats"
import { hasPaidPlan } from "@/lib/billing"

const startSession = chat.createStartSessionAction("teammates-chat")
const loadTranscript = chat.createLoadTranscriptAction(defaultStorage)

async function requireChatAccess(chatId: string) {
  await clerkAuth.protect()

  if (!(await getChatById(chatId))) notFound()

  if (!(await hasPaidPlan())) throw new Error("PAID_PLAN_REQUIRED")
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

export async function canUseChat({ chatId }: { chatId: string }) {
  await clerkAuth.protect()

  if (!(await getChatById(chatId))) notFound()

  return hasPaidPlan()
}
