import { AppSidebar } from "@/components/app-sidebar"
import { SidebarChatList } from "@/components/sidebar-chat-list"
import { SIDEBAR_COOKIE_NAME } from "@/lib/constants"
import { getUserBots, getUserChats } from "@/queries/bots"
import { cookies } from "next/headers"
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar"

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const [chats, bots] = await Promise.all([getUserChats(), getUserBots()])
  const cookieStore = await cookies()
  const sidebarOpen = cookieStore.get(SIDEBAR_COOKIE_NAME)?.value !== "false"
  const now = new Date()

  return (
    <SidebarProvider
      defaultOpen={sidebarOpen}
      className="[--sidebar-width-icon:5rem]"
    >
      <AppSidebar
        chats={chats}
        bots={bots}
        chatList={<SidebarChatList chats={chats} now={now} />}
      />
      <div className="relative flex w-full flex-1 flex-col">
        <SidebarTrigger className="absolute top-2 left-2 md:hidden" />
        {children}
      </div>
    </SidebarProvider>
  )
}
