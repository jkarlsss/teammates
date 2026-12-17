import Link from "next/link"
import { auth } from "@clerk/nextjs/server"
import { ArrowUpRight, Clock3, Cpu, Gauge, Bot } from "lucide-react"

import { UsageResetCountdown } from "@/components/usage-reset-countdown"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Progress,
  ProgressLabel,
  ProgressValue,
} from "@/components/ui/progress"
import { getUsageOverview, USAGE_LIMITS } from "@/lib/usage"

function percent(used: number, limit: number): number {
  if (limit <= 0) return 0
  return Math.min(100, Math.round((used / limit) * 100))
}

function UsageCard({
  title,
  description,
  icon: Icon,
  used,
  limit,
  formatted,
}: {
  title: string
  description: string
  icon: typeof Cpu
  used: number
  limit: number
  formatted: string
}) {
  const progress = percent(used, limit)
  const approachingLimit = progress >= 80

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-4">
          <CardTitle className="flex items-center gap-2">
            <Icon className="size-4 text-muted-foreground" />
            {title}
          </CardTitle>
          {approachingLimit ? (
            <Badge variant="destructive">Near limit</Badge>
          ) : null}
        </div>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Progress value={progress} aria-label={`${title} usage`}>
          <ProgressLabel>{formatted}</ProgressLabel>
          <ProgressValue />
        </Progress>
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>{progress}% used</span>
          <span>
            {title === "Bots"
              ? `${limit} max at once`
              : `Limit: ${formatted.split(" / ")[1]}`}
          </span>
        </div>
        {approachingLimit ? (
          <p className="text-xs text-destructive">
            You’re close to this plan limit. New usage will pause when it’s
            reached.
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}

export default async function UsagePage() {
  const { userId } = await auth()
  if (!userId) await auth.protect()
  const usage = await getUsageOverview(userId!)

  const aiUsed = usage.aiCostMicros / 1_000_000
  const sandboxHours = usage.sandboxSeconds / 3600

  return (
    <main className="min-h-svh bg-background px-6 py-12 text-foreground md:px-10">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="space-y-2">
          <p className="text-sm text-muted-foreground">Account</p>
          <h1 className="text-3xl font-semibold tracking-tight">Usage</h1>
          <p className="text-muted-foreground">
            Your plan usage is tracked for each Clerk subscription period.
          </p>
        </header>

        {usage.period ? (
          <>
            <Card className="border-primary/20 bg-primary/5">
              <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <Clock3 className="size-5 text-primary" />
                  <div>
                    <p className="font-medium">Usage resets in</p>
                    <p className="text-sm text-muted-foreground">
                      {new Date(usage.period.periodEnd).toLocaleString()}
                    </p>
                  </div>
                </div>
                <div className="text-xl font-semibold">
                  <UsageResetCountdown
                    periodEnd={usage.period.periodEnd.toISOString()}
                  />
                </div>
              </CardContent>
            </Card>

            <section className="grid gap-4 md:grid-cols-2">
              <UsageCard
                title="AI provider cost"
                description="Estimated Gemini input and output token charges this period."
                icon={Cpu}
                used={aiUsed}
                limit={USAGE_LIMITS.aiCostMicros / 1_000_000}
                formatted={`$${aiUsed.toFixed(2)} / $${(USAGE_LIMITS.aiCostMicros / 1_000_000).toFixed(2)}`}
              />
              <UsageCard
                title="Daytona sandbox time"
                description="Active time, including up to 30 idle minutes. Each VNC access token reserves its one-hour lifetime."
                icon={Gauge}
                used={sandboxHours}
                limit={USAGE_LIMITS.sandboxSeconds / 3600}
                formatted={`${sandboxHours.toFixed(1)} / ${USAGE_LIMITS.sandboxSeconds / 3600} hours`}
              />
              <UsageCard
                title="Bots"
                description="Concurrent bots with a persistent Daytona sandbox."
                icon={Bot}
                used={usage.activeBots}
                limit={USAGE_LIMITS.activeBots}
                formatted={`${usage.activeBots} / ${USAGE_LIMITS.activeBots}`}
              />
            </section>
          </>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>No active monthly plan</CardTitle>
              <CardDescription>
                Subscribe to a plan to get a tracked usage allowance.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Link
                href="/pricing"
                className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
              >
                View plans <ArrowUpRight className="size-4" />
              </Link>
            </CardContent>
          </Card>
        )}
      </div>
    </main>
  )
}
