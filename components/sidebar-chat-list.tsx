"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { formatDistanceStrict } from "date-fns"

import { ChatAvatar } from "@/components/chat-avatar"
import { GroupChatAvatar } from "@/components/group-chat-avatar"
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import type { getUserChats } from "@/queries/bots"

type UserChat = Awaited<ReturnType<typeof getUserChats>>[number]

export function SidebarChatList({
  chats,
  now,
}: {
  chats: UserChat[]
  now: Date
}) {
  const pathname = usePathname()

  return (
    <SidebarGroup>
      <SidebarGroupContent>
        <SidebarMenu className="gap-2">
          {chats.map((chat) => {
            const href = `/chats/${chat.id}`
            const isActive = pathname === href

            return (
              <SidebarMenuItem
                key={chat.id}
                className="group-data-[collapsible=icon]:flex group-data-[collapsible=icon]:justify-center"
              >
                <SidebarMenuButton
                  render={
                    <Link
                      href={href}
                      aria-current={isActive ? "page" : undefined}
                    />
                  }
                  isActive={isActive}
                  size="lg"
                  className="h-auto gap-3 px-3 py-1 group-data-[collapsible=icon]:size-12! group-data-[collapsible=icon]:p-1!"
                >
                  {chat.kind === "group" ? (
                    <GroupChatAvatar
                      members={chat.members}
                      className="size-10"
                    />
                  ) : (
                    <ChatAvatar
                      seed={chat.botAvatar ?? chat.id}
                      className="size-10 shrink-0"
                    />
                  )}
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex min-w-0 items-center justify-between gap-2">
                      <span className="truncate font-medium">
                        {chat.kind === "group"
                          ? (chat.name ?? "Group chat")
                          : (chat.botName ?? chat.name ?? "New chat")}
                      </span>
                      <time
                        dateTime={chat.lastMessageAt.toISOString()}
                        className="shrink-0 text-xs text-muted-foreground"
                      >
                        {formatDistanceStrict(chat.lastMessageAt, now)}
                      </time>
                    </span>
                    {chat.lastMessagePreview && (
                      <span className="truncate text-muted-foreground">
                        {chat.lastMessagePreview}
                      </span>
                    )}
                  </span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            )
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}
