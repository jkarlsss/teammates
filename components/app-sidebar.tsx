"use client"

import { Show, UserButton } from "@clerk/nextjs"
import { Plus, UsersRound } from "lucide-react"
import { Suspense, useState, type ReactNode } from "react"

import { BotDialog } from "@/components/bot-dialog"
import { Button } from "@/components/ui/button"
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
} from "@/components/ui/sidebar"

export function AppSidebar({
  chatList,
}: {
  chatList: ReactNode
}) {
  const [botDialogOpen, setBotDialogOpen] = useState(false)

  return (
    <Sidebar>
      <SidebarHeader className="items-end">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button variant="ghost" size="icon-lg" aria-label="Create" />}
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
        <BotDialog
          open={botDialogOpen}
          onOpenChange={setBotDialogOpen}
          showTrigger={false}
        />
      </SidebarHeader>
      <SidebarContent>{chatList}</SidebarContent>
      <SidebarFooter>
        <Suspense fallback={<div className="h-10" />}>
          <Show when="signed-in">
            <UserButton
              showName
              appearance={{
                elements: {
                  rootBox: { display: "flex", width: "100%" },
                  userButtonTrigger: {
                    width: "100%",
                    justifyContent: "flex-start",
                  },
                  userButtonBox: {
                    display: "flex",
                    width: "100%",
                    flexDirection: "row-reverse",
                    gap: "0.5rem",
                  },
                  userButtonOuterIdentifier: { flex: 1, textAlign: "left" },
                },
              }}
            />
          </Show>
        </Suspense>
      </SidebarFooter>
    </Sidebar>
  )
}
