"use client"

import { createContext, useContext, useState, type ReactNode } from "react"
import { usePanelRef } from "react-resizable-panels"

import { VncPreview } from "@/components/vnc-preview"
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable"

type ChatPanelContextValue = {
  togglePanel: () => void
  isPanelOpen: boolean
}

const ChatPanelContext = createContext<ChatPanelContextValue | null>(null)

export function useChatPanel() {
  const context = useContext(ChatPanelContext)

  if (!context) {
    throw new Error("useChatPanel must be used within ChatPanelLayout")
  }

  return context
}

export function ChatPanelLayout({
  children,
  chatId,
  botId,
  botName,
}: {
  children: ReactNode
  chatId: string
  botId: string | null
  botName: string
}) {
  const panelRef = usePanelRef()
  const [isPanelOpen, setIsPanelOpen] = useState(false)
  const contextValue: ChatPanelContextValue = {
    togglePanel() {
      if (panelRef.current?.isCollapsed()) {
        panelRef.current.expand()
        setIsPanelOpen(true)
      } else {
        panelRef.current?.collapse()
        setIsPanelOpen(false)
      }
    },
    isPanelOpen,
  }

  return (
    <ChatPanelContext.Provider value={contextValue}>
      <ResizablePanelGroup
        orientation="horizontal"
        className="h-svh min-h-0 overflow-hidden"
      >
        <ResizablePanel
          id="chat"
          defaultSize="100%"
          minSize="50%"
          className="min-h-0 min-w-0 overflow-hidden"
        >
          {children}
        </ResizablePanel>
        <ResizableHandle />
        <ResizablePanel
          id="desktop"
          panelRef={panelRef}
          defaultSize="0%"
          minSize="20%"
          maxSize="50%"
          collapsible
          className="min-h-0 min-w-0 overflow-hidden"
        >
          <VncPreview
            chatId={chatId}
            botId={botId}
            botName={botName}
          />
        </ResizablePanel>
      </ResizablePanelGroup>
    </ChatPanelContext.Provider>
  )
}
