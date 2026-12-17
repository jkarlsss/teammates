"use client"

import { useCallback } from "react"
import { useRouter } from "next/navigation"

import { toast } from "@/components/ui/toast"

export function usePlanUpgradeToast() {
  const router = useRouter()

  return useCallback(() => {
    toast.add({
      id: "paid-plan-required",
      title: "Upgrade to use bots and sandboxes.",
      description: "Choose a paid plan to unlock all features.",
      type: "error",
      timeout: 0,
      actionProps: {
        children: "View plans",
        onClick: () => router.push("/pricing"),
      },
    })
  }, [router])
}
