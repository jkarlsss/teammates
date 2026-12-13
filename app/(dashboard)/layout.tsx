import { AppSidebar } from "@/components/app-sidebar"
import {
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"

export default function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <SidebarProvider>
      <AppSidebar />
      <div className="relative flex w-full flex-1 flex-col">
        <SidebarTrigger className="absolute left-2 top-2 md:hidden" />
        {children}
      </div>
    </SidebarProvider>
  )
}
