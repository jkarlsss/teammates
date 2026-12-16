import { Avatar, Style } from "@dicebear/core"
import gaze from "@dicebear/styles/gaze.json"
import Image from "next/image"
import { cn } from "cn"

type ChatAvatarProps = {
  seed: string
  animated?: boolean
  className?: string
}

export function ChatAvatar({
  seed,
  animated = false,
  className,
}: ChatAvatarProps) {
  const src = new Avatar(new Style(gaze), {
    seed,
    animation: animated,
  }).toDataUri()

  return (
    <Image
      src={src}
      alt=""
      aria-hidden="true"
      width={32}
      height={32}
      unoptimized
      className={cn("size-8", className)}
    />
  )
}
