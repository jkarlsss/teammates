import "server-only"

import { clerkClient } from "@clerk/nextjs/server"
import { and, eq, sql } from "drizzle-orm"

import { db } from "@/lib/db"
import { bots, usagePeriods } from "@/lib/db/schema"

export const USAGE_LIMITS = {
  aiCostMicros: 5_000_000,
  sandboxSeconds: 100 * 60 * 60,
  activeBots: 3,
} as const

export const DAYTONA_IDLE_PAUSE_SECONDS = 30 * 60
export const GEMINI_INPUT_MICRODOLLARS_PER_TOKEN = 0.25
export const GEMINI_OUTPUT_MICRODOLLARS_PER_TOKEN = 1.5
export const GEMINI_MODEL_ID = "gemini-3.1-flash-lite"

export type UsagePeriod = {
  periodStart: Date
  periodEnd: Date
}

export type UsageOverview = {
  period: UsagePeriod | null
  inputTokens: number
  outputTokens: number
  aiCostMicros: number
  sandboxSeconds: number
  activeBots: number
}

export class UsageLimitError extends Error {
  constructor(readonly limit: "ai" | "daytona" | "bots") {
    super(
      limit === "ai"
        ? "Your monthly AI usage limit has been reached. Check Usage in the account menu for the reset time."
        : limit === "daytona"
          ? "Your monthly Daytona usage limit has been reached. Check Usage in the account menu for the reset time."
          : "Your plan includes up to 3 bots. Delete a bot before creating another."
    )
    this.name = "UsageLimitError"
  }
}

export async function getClerkUsagePeriod(
  userId: string
): Promise<UsagePeriod | null> {
  const clerk = await clerkClient()
  try {
    const subscription = await clerk.billing.getUserBillingSubscription(userId)
    const activeItem = subscription.subscriptionItems.find(
      (item) => item.status === "active" && item.plan?.slug === "pro"
    )

    if (!activeItem?.periodEnd) return null
    const period = {
      periodStart: new Date(activeItem.periodStart),
      periodEnd: new Date(activeItem.periodEnd),
    }
    const now = Date.now()
    if (
      period.periodStart.getTime() > now ||
      period.periodEnd.getTime() <= now
    ) {
      return null
    }
    return period
  } catch {
    return null
  }
}

export async function assertAiUsageAvailable(
  userId: string
): Promise<UsagePeriod> {
  const period = await getClerkUsagePeriod(userId)
  if (!period) throw new UsageLimitError("ai")

  const [usage] = await db
    .select({ aiCostMicros: usagePeriods.aiCostMicros })
    .from(usagePeriods)
    .where(
      and(
        eq(usagePeriods.userId, userId),
        eq(usagePeriods.periodStart, period.periodStart)
      )
    )
    .limit(1)

  if ((usage?.aiCostMicros ?? 0) >= USAGE_LIMITS.aiCostMicros) {
    throw new UsageLimitError("ai")
  }
  return period
}

async function ensureUsageRow(userId: string, period: UsagePeriod) {
  await db
    .insert(usagePeriods)
    .values({ userId, ...period })
    .onConflictDoNothing()
}

export async function reserveAiStep(
  userId: string,
  period: UsagePeriod,
  inputCharacters: number,
  maxOutputTokens: number
): Promise<number | null> {
  const estimatedInputTokens = Math.ceil(inputCharacters * 0.6) + 10_000
  const reservationMicros = Math.ceil(
    (estimatedInputTokens * GEMINI_INPUT_MICRODOLLARS_PER_TOKEN +
      maxOutputTokens * GEMINI_OUTPUT_MICRODOLLARS_PER_TOKEN) *
      1.25
  )

  await ensureUsageRow(userId, period)
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ aiCostMicros: usagePeriods.aiCostMicros })
      .from(usagePeriods)
      .where(
        and(
          eq(usagePeriods.userId, userId),
          eq(usagePeriods.periodStart, period.periodStart)
        )
      )
      .for("update")

    if (
      !row ||
      row.aiCostMicros + reservationMicros > USAGE_LIMITS.aiCostMicros
    )
      return null

    await tx
      .update(usagePeriods)
      .set({
        aiCostMicros: row.aiCostMicros + reservationMicros,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(usagePeriods.userId, userId),
          eq(usagePeriods.periodStart, period.periodStart)
        )
      )
    return reservationMicros
  })
}

export async function settleAiStep(
  userId: string,
  period: UsagePeriod,
  reservationMicros: number,
  inputTokens: number,
  outputTokens: number
): Promise<void> {
  const actualMicros = Math.ceil(
    inputTokens * GEMINI_INPUT_MICRODOLLARS_PER_TOKEN +
      outputTokens * GEMINI_OUTPUT_MICRODOLLARS_PER_TOKEN
  )
  await db
    .update(usagePeriods)
    .set({
      aiCostMicros: sql`${usagePeriods.aiCostMicros} + ${actualMicros - reservationMicros}`,
      inputTokens: sql`${usagePeriods.inputTokens} + ${inputTokens}`,
      outputTokens: sql`${usagePeriods.outputTokens} + ${outputTokens}`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(usagePeriods.userId, userId),
        eq(usagePeriods.periodStart, period.periodStart)
      )
    )
}

export async function releaseAiStep(
  userId: string,
  period: UsagePeriod,
  reservationMicros: number
): Promise<void> {
  await db
    .update(usagePeriods)
    .set({
      aiCostMicros: sql`GREATEST(0, ${usagePeriods.aiCostMicros} - ${reservationMicros})`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(usagePeriods.userId, userId),
        eq(usagePeriods.periodStart, period.periodStart)
      )
    )
}

export async function recordDaytonaActivity(
  userId: string,
  botId: string,
  period: UsagePeriod,
  reservedSeconds = 0
): Promise<void> {
  const now = new Date()
  await ensureUsageRow(userId, period)
  await db.transaction(async (tx) => {
    const [bot] = await tx
      .select({ lastActiveAt: bots.sandboxLastActiveAt })
      .from(bots)
      .where(and(eq(bots.id, botId), eq(bots.userId, userId)))
      .for("update")

    if (!bot) throw new Error("Bot unavailable.")

    const previous = bot.lastActiveAt
    const activeSeconds = previous
      ? Math.max(
          0,
          Math.floor(
            (Math.min(
              now.getTime(),
              previous.getTime() + DAYTONA_IDLE_PAUSE_SECONDS * 1000,
              period.periodEnd.getTime()
            ) -
              Math.max(previous.getTime(), period.periodStart.getTime())) /
              1000
          )
        )
      : 0

    const [usage] = await tx
      .select({ sandboxSeconds: usagePeriods.sandboxSeconds })
      .from(usagePeriods)
      .where(
        and(
          eq(usagePeriods.userId, userId),
          eq(usagePeriods.periodStart, period.periodStart)
        )
      )
      .for("update")

    if (
      !usage ||
      usage.sandboxSeconds + activeSeconds + reservedSeconds >
        USAGE_LIMITS.sandboxSeconds
    ) {
      throw new UsageLimitError("daytona")
    }

    await tx
      .update(usagePeriods)
      .set({
        sandboxSeconds: usage.sandboxSeconds + activeSeconds + reservedSeconds,
        updatedAt: now,
      })
      .where(
        and(
          eq(usagePeriods.userId, userId),
          eq(usagePeriods.periodStart, period.periodStart)
        )
      )
    await tx
      .update(bots)
      .set({
        sandboxLastActiveAt: new Date(now.getTime() + reservedSeconds * 1000),
      })
      .where(and(eq(bots.id, botId), eq(bots.userId, userId)))
  })
}

export async function getUsageOverview(userId: string): Promise<UsageOverview> {
  const period = await getClerkUsagePeriod(userId)
  const [rows, botRows] = await Promise.all([
    period
      ? db
          .select({
            inputTokens: usagePeriods.inputTokens,
            outputTokens: usagePeriods.outputTokens,
            aiCostMicros: usagePeriods.aiCostMicros,
            sandboxSeconds: usagePeriods.sandboxSeconds,
          })
          .from(usagePeriods)
          .where(
            and(
              eq(usagePeriods.userId, userId),
              eq(usagePeriods.periodStart, period.periodStart)
            )
          )
          .limit(1)
      : Promise.resolve([]),
    db
      .select({ id: bots.id, lastActiveAt: bots.sandboxLastActiveAt })
      .from(bots)
      .where(eq(bots.userId, userId)),
  ])

  return {
    period,
    inputTokens: rows[0]?.inputTokens ?? 0,
    outputTokens: rows[0]?.outputTokens ?? 0,
    aiCostMicros: rows[0]?.aiCostMicros ?? 0,
    sandboxSeconds:
      (rows[0]?.sandboxSeconds ?? 0) +
      (period
        ? botRows.reduce((total, bot) => {
            if (!bot.lastActiveAt) return total
            const now = Date.now()
            const activeUntil = Math.min(
              now,
              bot.lastActiveAt.getTime() + DAYTONA_IDLE_PAUSE_SECONDS * 1000,
              period.periodEnd.getTime()
            )
            const activeFrom = Math.max(
              bot.lastActiveAt.getTime(),
              period.periodStart.getTime()
            )
            return (
              total + Math.max(0, Math.floor((activeUntil - activeFrom) / 1000))
            )
          }, 0)
        : 0),
    activeBots: botRows.length,
  }
}
