"use client"

import { useEffect, useState } from "react"

function formatRemaining(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000))
  const days = Math.floor(totalSeconds / 86_400)
  const hours = Math.floor((totalSeconds % 86_400) / 3_600)
  const minutes = Math.floor((totalSeconds % 3_600) / 60)
  return `${days}d ${hours}h ${minutes}m`
}

export function UsageResetCountdown({ periodEnd }: { periodEnd: string }) {
  const [remaining, setRemaining] = useState("—")

  useEffect(() => {
    const update = () =>
      setRemaining(formatRemaining(Date.parse(periodEnd) - Date.now()))
    update()
    const interval = window.setInterval(update, 60_000)
    return () => window.clearInterval(interval)
  }, [periodEnd])

  return <span className="font-medium tabular-nums">{remaining}</span>
}
