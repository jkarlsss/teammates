import { auth } from "@clerk/nextjs/server"
import { notFound } from "next/navigation"

import { ChatHeader } from "@/components/chat-header"
import { ChatInterface } from "@/components/chat-interface"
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
    <main className="dark flex min-h-svh flex-col bg-background text-foreground">
      <ChatHeader bot={chat.bot} />
      <ChatInterface chatId={chat.id} />
    </main>
  )
}
