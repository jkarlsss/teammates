"use client"

import { useEffect, useRef, useState } from "react"
import { Monitor, X } from "lucide-react"

import { getChatVncConnection } from "@/app/actions/vnc"
import { Button } from "@/components/ui/button"
import { usePlanUpgradeToast } from "@/components/plan-upgrade-toast"

type VncState =
  "loading" | "connecting" | "connected" | "limitReached" | "unavailable"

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
  const rfbRef = useRef<import("@novnc/novnc").default | null>(null)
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
        } else if (result.limitReached) {
          setState("limitReached")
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

        const RFB = module.default
        rfb = new RFB(previewHostRef.current, connectionUrl, { shared: true })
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
    }
  }, [connectionUrl])

  useEffect(() => {
    const rfb = rfbRef.current

    if (!rfb) return
    rfb.viewOnly = !fullscreen
    if (fullscreen) rfb.focus()
  }, [fullscreen, state])

  return (
    <section
      className={
        fullscreen
          ? "fixed inset-0 z-[100] flex min-h-0 flex-col bg-black text-white"
          : "flex h-full min-h-0 flex-col bg-black text-white"
      }
    >
      <div className="flex h-11 shrink-0 items-center justify-between px-3">
        <div className="flex min-w-0 items-center gap-2">
          {!fullscreen && (
            <Monitor aria-hidden="true" className="size-4 text-white/80" />
          )}
          {fullscreen && (
            <span className="truncate text-sm font-medium">
              {botName}&apos;s screen
            </span>
          )}
        </div>
        <span className="text-xs text-white/60">
          {state === "connecting" ? "Connecting…" : null}
        </span>
        {fullscreen && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Exit fullscreen"
            onClick={() => setFullscreen(false)}
          >
            <X />
          </Button>
        )}
      </div>

      <div
        className={
          fullscreen
            ? "relative mx-2 mb-2 min-h-0 flex-1 overflow-hidden bg-black"
            : "relative mx-2 aspect-video max-h-[55vh] shrink-0 overflow-hidden rounded-lg border border-white/15 bg-black"
        }
      >
        <div
          ref={previewHostRef}
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center overflow-hidden [&_canvas]:max-h-full [&_canvas]:max-w-full"
        />
        {state !== "connected" && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 text-center text-sm text-white/60">
            {state === "loading" || state === "connecting"
              ? "Starting desktop preview…"
              : state === "limitReached"
                ? "Your Daytona usage limit has been reached. Check Usage for the reset time."
                : "Desktop preview is unavailable."}
          </div>
        )}
        {state !== "unavailable" && !fullscreen && (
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

      {!fullscreen && (
        <p className="shrink-0 px-2 py-2 text-center text-xs text-white/60">
          {botName}&apos;s screen
        </p>
      )}
    </section>
  )
}
