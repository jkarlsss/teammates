import { Plus } from "lucide-react"
import { randomUUID } from "node:crypto"
import { connection } from "next/server"

import { Button } from "@/components/ui/button"
import { ChatAvatar } from "@/components/chat-avatar"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"

export default async function Page() {
  await connection()
  const avatarSeed = randomUUID()

  return (
    <main className="dark min-h-svh bg-background text-foreground">
      <Empty className="min-h-svh gap-4 rounded-none border-0 p-6">
        <EmptyHeader className="max-w-md">
          <ChatAvatar seed={avatarSeed} />
          <EmptyTitle>Meet your first bot</EmptyTitle>
          <EmptyDescription className="max-w-md">
            Every bot gets its own personality, memory, and face. Spin one up
            and start the conversation.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="w-auto">
          <Button variant="secondary">
            <Plus data-icon="inline-start" />
            Create a new bot
          </Button>
        </EmptyContent>
      </Empty>
    </main>
  )
}
