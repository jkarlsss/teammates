import { auth } from "@clerk/nextjs/server"
import { notFound } from "next/navigation"

import { ChatPanelLayout } from "@/components/chat-panel-layout"
import { ChatHeader } from "@/components/chat-header"
import { ChatInterface } from "@/components/chat-interface"
import { getChatById } from "@/queries/chats"
import { getUserBots } from "@/queries/bots"

export default async function Page({
  params,
}: {
  params: Promise<{ chatId: string }>
}) {
  await auth.protect()
  const { chatId } = await params
  const chat = await getChatById(chatId)

  if (!chat) notFound()

  const bots = chat.kind === "group" ? await getUserBots() : []

  return (
    <ChatPanelLayout
      chatId={chat.id}
      botId={chat.bot?.id ?? null}
      botName={
        chat.kind === "group"
          ? (chat.name ?? "Group chat")
          : (chat.bot?.name ?? "Sandbox")
      }
    >
      <main className="dark flex h-full min-h-0 flex-col overflow-hidden bg-background text-foreground">
        <ChatHeader
          bot={chat.bot}
          chatId={chat.id}
          bots={bots}
          kind={chat.kind}
          name={chat.name}
          members={chat.members}
        />
        <ChatInterface
          chatId={chat.id}
          kind={chat.kind}
          members={chat.members}
        />
      </main>
    </ChatPanelLayout>
  )
}
