"use client"

import { useState } from "react"
import { Monitor, Moon, Sun } from "lucide-react"

import { BotDialog } from "@/components/bot-dialog"
import { ChatAvatar } from "@/components/chat-avatar"
import { GroupChatAvatar } from "@/components/group-chat-avatar"
import { GroupChatEditDialog } from "@/components/group-chat-edit-dialog"
import { useChatPanel } from "@/components/chat-panel-layout"
import { Button } from "@/components/ui/button"
import { useTheme } from "@/components/theme-provider"

export function ChatHeader({
  bot,
  kind = "direct",
  name,
  members = [],
  chatId,
  bots = [],
}: {
  bot: {
    id: string
    name: string
    avatar: string
    job: string
    instructions: string
  } | null
  kind?: "direct" | "group"
  name?: string | null
  members?: { id: string; name: string; avatar: string }[]
  chatId: string
  bots?: { id: string; name: string; avatar: string }[]
}) {
  const [editOpen, setEditOpen] = useState(false)
  const { togglePanel, isPanelOpen } = useChatPanel()
  const { resolvedTheme, setTheme } = useTheme()

  return (
    <header className="flex h-16 w-full shrink-0 items-center justify-between border-b border-border bg-background px-5 text-foreground">
      <div className="flex min-w-0 items-center gap-2">
        {kind === "group" ? (
          <>
            <h1 className="min-w-0 truncate text-lg font-semibold">
              <Button
                type="button"
                variant="ghost"
                className="h-auto max-w-full gap-2 px-1.5 py-1 text-inherit hover:bg-muted hover:text-foreground"
                aria-label={`Edit ${name ?? "group chat"}`}
                onClick={() => setEditOpen(true)}
              >
                <GroupChatAvatar
                  members={members}
                  className="size-7 shrink-0"
                />
                <span className="truncate">{name ?? "Group chat"}</span>
              </Button>
            </h1>
            <GroupChatEditDialog
              chatId={chatId}
              name={name ?? "Group chat"}
              members={members}
              bots={bots}
              open={editOpen}
              onOpenChange={setEditOpen}
            />
          </>
        ) : bot ? (
          <>
            <h1 className="min-w-0 truncate text-lg font-semibold">
              <Button
                type="button"
                variant="ghost"
                className="h-auto max-w-full gap-2 px-1.5 py-1 text-inherit hover:bg-muted hover:text-foreground"
                aria-label={`Edit ${bot.name}`}
                onClick={() => setEditOpen(true)}
              >
                <ChatAvatar seed={bot.avatar} className="size-7 shrink-0" />
                <span className="truncate">{bot.name}</span>
              </Button>
            </h1>
            <BotDialog
              bot={bot}
              open={editOpen}
              onOpenChange={setEditOpen}
              showTrigger={false}
            />
          </>
        ) : (
          <h1 className="truncate text-lg font-semibold">Chat</h1>
        )}
      </div>

      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Dark mode"
          aria-pressed={resolvedTheme === "dark"}
          title={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} mode`}
          className="text-foreground hover:bg-muted hover:text-foreground"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        >
          {resolvedTheme === "dark" ? (
            <Sun aria-hidden="true" />
          ) : (
            <Moon aria-hidden="true" />
          )}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Desktop view"
          aria-pressed={isPanelOpen}
          className="hidden text-foreground hover:bg-muted hover:text-foreground md:inline-flex"
          onClick={togglePanel}
        >
          <Monitor />
        </Button>
      </div>
    </header>
  )
}
