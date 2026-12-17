import "server-only"

import { auth } from "@clerk/nextjs/server"

export const PAID_PLAN_SLUG = "pro"

export async function hasPaidPlan() {
  const { has } = await auth()
  return has({ plan: PAID_PLAN_SLUG })
}
