import { AppSidebar } from "@/components/app-sidebar"
import { SidebarChatList } from "@/components/sidebar-chat-list"
import { SIDEBAR_COOKIE_NAME } from "@/lib/constants"
import { getUserChats } from "@/queries/bots"
import { cookies } from "next/headers"
import {
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const chats = await getUserChats()
  const cookieStore = await cookies()
  const sidebarOpen = cookieStore.get(SIDEBAR_COOKIE_NAME)?.value !== "false"

  return (
    <SidebarProvider
      defaultOpen={sidebarOpen}
      className="[--sidebar-width-icon:5rem]"
    >
      <AppSidebar
        chats={chats}
        chatList={<SidebarChatList chats={chats} />}
      />
      <div className="relative flex w-full flex-1 flex-col">
        <SidebarTrigger className="absolute left-2 top-2 md:hidden" />
        {children}
      </div>
    </SidebarProvider>
  )
}
