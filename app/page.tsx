import { Show, UserButton } from "@clerk/nextjs"
import Link from "next/link"
import { Suspense } from "react"

import { Button, buttonVariants } from "@/components/ui/button"

export default function Page() {
  return (
    <div className="min-h-svh p-6">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-end gap-3">
        <Suspense fallback={null}>
          <Show when="signed-out">
            <Link href="/sign-in" className={buttonVariants({ variant: "ghost" })}>
              Sign in
            </Link>
            <Link href="/sign-up" className={buttonVariants()}>
              Create account
            </Link>
          </Show>
          <Show when="signed-in">
            <UserButton />
          </Show>
        </Suspense>
      </header>

      <main className="mx-auto flex max-w-5xl pt-16">
        <div className="flex max-w-md min-w-0 flex-col gap-4 text-sm leading-loose">
          <div>
            <h1 className="font-medium">Project ready!</h1>
            <p>You may now add components and start building.</p>
            <p>We&apos;ve already added the button component for you.</p>
            <Button className="mt-2">Button</Button>
          </div>
          <div className="font-mono text-xs text-muted-foreground">
            (Press <kbd>d</kbd> to toggle dark mode)
          </div>
        </div>
      </main>
    </div>
  )
}
