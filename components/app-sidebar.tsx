"use client"

import { Show, UserButton } from "@clerk/nextjs"
import { Plus, Search, UsersRound } from "lucide-react"
import { useRouter } from "next/navigation"
import { Suspense, useEffect, useState, type ReactNode } from "react"

import { BotDialog } from "@/components/bot-dialog"
import { ChatAvatar } from "@/components/chat-avatar"
import { Button } from "@/components/ui/button"
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import type { getUserChats } from "@/queries/bots"

type UserChat = Awaited<ReturnType<typeof getUserChats>>[number]

export function AppSidebar({
  chatList,
  chats,
}: {
  chatList: ReactNode
  chats: UserChat[]
}) {
  const [botDialogOpen, setBotDialogOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const router = useRouter()
  const { state } = useSidebar()

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        setSearchOpen(true)
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [])

  const directChats = chats.filter((chat) => chat.kind === "direct")

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="items-end group-data-[collapsible=icon]:items-center">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-lg"
                className="group-data-[collapsible=icon]:size-12!"
                aria-label="Create"
              />
            }
          >
            <Plus />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-[22.5rem] min-w-0 rounded-xl p-1"
          >
            <DropdownMenuItem
              className="h-11 gap-3 px-4 text-lg"
              onClick={() => setBotDialogOpen(true)}
            >
              <Plus />
              Create new bot
            </DropdownMenuItem>
            <DropdownMenuItem className="h-11 gap-3 px-4 text-lg">
              <UsersRound />
              Create group chat
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          variant="ghost"
          className="h-12 w-full justify-start gap-3 rounded-lg border border-input bg-muted px-3 py-1 text-base font-normal text-muted-foreground transition-colors outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 group-data-[collapsible=icon]:size-12! group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:border-transparent group-data-[collapsible=icon]:bg-transparent group-data-[collapsible=icon]:px-0 group-data-[collapsible=icon]:text-sidebar-foreground group-data-[collapsible=icon]:hover:bg-transparent"
          onClick={() => setSearchOpen(true)}
          aria-label="Search chats"
        >
          <Search />
          <span className="flex-1 text-left group-data-[collapsible=icon]:hidden">Search</span>
          <KbdGroup className="group-data-[collapsible=icon]:hidden">
            <Kbd>⌘</Kbd>
            <Kbd>K</Kbd>
          </KbdGroup>
        </Button>
        <BotDialog
          open={botDialogOpen}
          onOpenChange={setBotDialogOpen}
          showTrigger={false}
        />
        <CommandDialog
          open={searchOpen}
          onOpenChange={setSearchOpen}
          title="Search chats"
          description="Search your chats and select one to open it."
        >
          <Command>
            <CommandInput placeholder="Search chats..." />
            <CommandList>
              <CommandEmpty>No chats found.</CommandEmpty>
              <CommandGroup heading="Chats">
                {directChats.map((chat) => {
                  const name = chat.botName ?? chat.name ?? "New chat"

                  return (
                    <CommandItem
                      key={chat.id}
                      value={`${name} ${chat.lastMessagePreview ?? ""}`}
                      onSelect={() => {
                        setSearchOpen(false)
                        router.push(`/chats/${chat.id}`)
                      }}
                      className="h-auto gap-3 px-3 py-2"
                    >
                      <ChatAvatar
                        seed={chat.botAvatar ?? chat.id}
                        className="size-10 shrink-0"
                      />
                      <span className="truncate font-medium">{name}</span>
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </CommandDialog>
      </SidebarHeader>
      <SidebarContent>{chatList}</SidebarContent>
      <SidebarFooter>
        <Suspense fallback={<div className="h-10" />}>
          <Show when="signed-in">
            <div className="w-full group-data-[collapsible=icon]:w-12 group-data-[collapsible=icon]:self-center">
              <UserButton
                showName={state === "expanded"}
                appearance={{
                  elements: {
                    rootBox: { display: "flex", width: "100%" },
                    userButtonTrigger: {
                      width: "100%",
                      height: "3rem",
                      justifyContent:
                        state === "collapsed" ? "center" : "flex-start",
                    },
                    userButtonBox: {
                      display: "flex",
                      width: "100%",
                      flexDirection:
                        state === "collapsed" ? "row" : "row-reverse",
                      justifyContent:
                        state === "collapsed" ? "center" : "flex-start",
                      gap: "0.5rem",
                    },
                    userButtonOuterIdentifier: { flex: 1, textAlign: "left" },
                  },
                }}
              />
            </div>
          </Show>
        </Suspense>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
