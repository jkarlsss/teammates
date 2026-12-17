import { PricingTable } from "@clerk/nextjs"
import Link from "next/link"

import { Button } from "@/components/ui/button"

export default function PricingPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-6 py-12">
      <div className="flex flex-col gap-4">
        <Button
          variant="ghost"
          render={<Link href="/" />}
          nativeButton={false}
          className="w-fit"
        >
          Back to Teammates
        </Button>
        <div className="flex flex-col gap-3">
          <p className="text-sm font-medium text-muted-foreground">
            Plans
          </p>
          <h1 className="text-4xl font-semibold tracking-tight">
            Choose your plan
          </h1>
          <p className="max-w-2xl text-muted-foreground">
            Upgrade to create and use bots, and connect to their sandboxes.
            Every paid plan unlocks all features.
          </p>
        </div>
      </div>
      <PricingTable for="user" newSubscriptionRedirectUrl="/" />
    </main>
  )
}
