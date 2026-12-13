import Link from "next/link"
import { formatDistanceToNowStrict } from "date-fns"

import { ChatAvatar } from "@/components/chat-avatar"
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { getUserChats } from "@/queries/bots"

export async function SidebarChatList() {
  const chats = await getUserChats()

  return (
    <SidebarGroup>
      <SidebarGroupContent>
        <SidebarMenu>
          {chats.map((chat) => (
            <SidebarMenuItem key={chat.id}>
              <SidebarMenuButton
                render={<Link href={`/chats/${chat.id}`} />}
                size="lg"
                className="h-auto gap-3 px-3 py-1"
              >
                <ChatAvatar
                  seed={chat.botAvatar ?? chat.id}
                  className="size-10 shrink-0"
                />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex min-w-0 items-center justify-between gap-2">
                    <span className="truncate font-medium">
                      {chat.botName ?? chat.name ?? "New chat"}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatDistanceToNowStrict(chat.lastMessageAt)}
                    </span>
                  </span>
                  {chat.lastMessagePreview && (
                    <span className="truncate text-muted-foreground">
                      {chat.lastMessagePreview}
                    </span>
                  )}
                </span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}
