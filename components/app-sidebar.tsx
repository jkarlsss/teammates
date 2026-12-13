import { Show, UserButton } from "@clerk/nextjs"
import { Suspense } from "react"

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
} from "@/components/ui/sidebar"

export function AppSidebar() {
  return (
    <Sidebar>
      <SidebarContent />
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
