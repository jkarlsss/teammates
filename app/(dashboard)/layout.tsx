import { AppSidebar } from "@/components/app-sidebar"
import { SidebarChatList } from "@/components/sidebar-chat-list"
import {
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { Suspense } from "react"

export default function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <SidebarProvider>
      <AppSidebar
        chatList={
          <Suspense>
            <SidebarChatList />
          </Suspense>
        }
      />
      <div className="relative flex w-full flex-1 flex-col">
        <SidebarTrigger className="absolute left-2 top-2 md:hidden" />
        {children}
      </div>
    </SidebarProvider>
  )
}
