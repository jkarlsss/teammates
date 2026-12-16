import { cn } from "cn"

import { ChatAvatar } from "@/components/chat-avatar"

type GroupChatMember = { id: string; avatar: string }

export function GroupChatAvatar({
  members,
  className,
}: {
  members: GroupChatMember[]
  className?: string
}) {
  const visibleMembers = members.slice(0, 3)
  const count = members.length

  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative block size-8 shrink-0 overflow-hidden",
        className
      )}
    >
      <span
        className={cn(
          "absolute inset-0 grid grid-cols-2 grid-rows-2",
          count === 1 && "grid-cols-1 grid-rows-1"
        )}
      >
        {visibleMembers.map((member, index) => (
          <span
            key={member.id}
            className={cn(
              "relative size-full overflow-hidden rounded-full ring-1 ring-background",
              count === 2 && index === 1 && "-ml-1",
              count === 3 && index === 2 && "col-span-2 mx-auto w-1/2"
            )}
          >
            <ChatAvatar seed={member.avatar} className="size-full" />
          </span>
        ))}
        {count > 3 && (
          <span className="flex size-full items-center justify-center rounded-md bg-muted text-[10px] font-semibold text-foreground">
            +{count - 3}
          </span>
        )}
      </span>
    </span>
  )
}
