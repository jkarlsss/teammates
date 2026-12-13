import { auth } from "@clerk/nextjs/server"
import { notFound } from "next/navigation"

import { ChatHeader } from "@/components/chat-header"
import { getChatById } from "@/queries/chats"

export default async function Page({
  params,
}: {
  params: Promise<{ chatId: string }>
}) {
  await auth.protect()
  const { chatId } = await params
  const chat = await getChatById(chatId)

  if (!chat) notFound()

  return (
    <main className="dark min-h-svh bg-background text-foreground">
      <ChatHeader bot={chat.bot} />
    </main>
  )
}
