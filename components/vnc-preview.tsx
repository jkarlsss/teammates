"use client"

import { useEffect, useRef, useState } from "react"
import { Monitor, X } from "lucide-react"

import { getChatVncConnection } from "@/app/actions/vnc"
import { Button } from "@/components/ui/button"
import { usePlanUpgradeToast } from "@/components/plan-upgrade-toast"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogPortal,
  DialogTitle,
} from "@/components/ui/dialog"

type VncState = "loading" | "connecting" | "connected" | "unavailable"

export function VncPreview({
  chatId,
  botId,
  botName,
}: {
  chatId: string
  botId: string | null
  botName: string
}) {
  const showPlanUpgradeToast = usePlanUpgradeToast()
  const previewHostRef = useRef<HTMLDivElement>(null)
  const dialogHostRef = useRef<HTMLDivElement>(null)
  const rfbRef = useRef<import("@novnc/novnc").default | null>(null)
  const displayRef = useRef<HTMLDivElement | null>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const [connectionUrl, setConnectionUrl] = useState<string | null>(null)
  const [state, setState] = useState<VncState>(
    botId ? "loading" : "unavailable"
  )

  useEffect(() => {
    if (!botId) return

    let cancelled = false

    getChatVncConnection(chatId)
      .then((result) => {
        if (cancelled) return
        if (!result) {
          setState("unavailable")
          return
        }
        if (result.upgradeRequired) {
          showPlanUpgradeToast()
          setState("unavailable")
        } else if (result.url) setConnectionUrl(result.url)
        else setState("unavailable")
      })
      .catch(() => {
        if (!cancelled) setState("unavailable")
      })

    return () => {
      cancelled = true
    }
  }, [botId, chatId, showPlanUpgradeToast])

  useEffect(() => {
    if (!connectionUrl || !previewHostRef.current) return

    let cancelled = false
    let rfb: import("@novnc/novnc").default | null = null

    void import("@novnc/novnc").then(
      (module: typeof import("@novnc/novnc")) => {
        if (cancelled || !previewHostRef.current) return

        const display = document.createElement("div")
        display.className = "size-full min-h-0 min-w-0 overflow-hidden"
        previewHostRef.current.replaceChildren(display)
        displayRef.current = display

        const RFB = module.default
        rfb = new RFB(display, connectionUrl, { shared: true })
        rfb.scaleViewport = true
        rfb.viewOnly = true
        rfbRef.current = rfb
        setState("connecting")

        rfb.addEventListener("connect", () => setState("connected"))
        rfb.addEventListener("disconnect", () => setState("unavailable"))
      }
    )

    return () => {
      cancelled = true
      rfb?.disconnect()
      rfbRef.current = null
      displayRef.current = null
    }
  }, [connectionUrl])

  useEffect(() => {
    const host = fullscreen ? dialogHostRef.current : previewHostRef.current
    const display = displayRef.current
    const rfb = rfbRef.current

    if (!host || !display) return

    host.replaceChildren(display)
    if (rfb) {
      rfb.viewOnly = !fullscreen
      if (fullscreen) rfb.focus()
    }
  }, [fullscreen, state])

  function keepDialogOpen(open: boolean) {
    if (open) setFullscreen(true)
  }

  return (
    <section className="flex h-full min-h-0 flex-col bg-black text-white">
      <div className="flex h-11 shrink-0 items-center justify-between px-3">
        <Monitor aria-hidden="true" className="size-4 text-white/80" />
        <span className="text-xs text-white/60">
          {state === "connecting" ? "Connecting…" : null}
        </span>
      </div>

      <div className="relative mx-2 aspect-video max-h-[55vh] shrink-0 overflow-hidden rounded-lg border border-white/15 bg-black">
        <div
          ref={previewHostRef}
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center overflow-hidden [&_canvas]:max-h-full [&_canvas]:max-w-full"
        />
        {state !== "connected" && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 text-center text-sm text-white/60">
            {state === "loading" || state === "connecting"
              ? "Starting desktop preview…"
              : "Desktop preview is unavailable."}
          </div>
        )}
        {state !== "unavailable" && (
          <Button
            type="button"
            variant="ghost"
            aria-label="Open desktop preview fullscreen"
            className="absolute inset-0 size-full rounded-none bg-transparent hover:bg-transparent focus-visible:ring-inset"
            onClick={() => setFullscreen(true)}
          >
            <span className="sr-only">Open desktop preview fullscreen</span>
          </Button>
        )}
      </div>

      <p className="shrink-0 px-2 py-2 text-center text-xs text-white/60">
        {botName}&apos;s screen
      </p>

      <Dialog
        open={fullscreen}
        onOpenChange={keepDialogOpen}
        disablePointerDismissal
      >
        <DialogPortal>
          <DialogContent
            showCloseButton={false}
            className="flex h-[100dvh] w-screen max-w-none flex-col gap-0 overflow-hidden rounded-none border-0 bg-black p-0 sm:max-w-none"
          >
            <header className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-4 text-white">
              <div className="flex flex-col gap-1">
                <DialogTitle className="text-sm font-medium">
                  {botName}&apos;s screen
                </DialogTitle>
                <DialogDescription className="text-xs text-white/60">
                  Interactive sandbox desktop
                </DialogDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Exit fullscreen"
                onClick={() => setFullscreen(false)}
              >
                <X />
              </Button>
            </header>
            <div className="min-h-0 flex-1 overflow-hidden p-2 sm:p-4">
              <div
                ref={dialogHostRef}
                className="flex size-full items-center justify-center overflow-hidden [&_canvas]:max-h-full [&_canvas]:max-w-full"
              />
            </div>
          </DialogContent>
        </DialogPortal>
      </Dialog>
    </section>
  )
}
