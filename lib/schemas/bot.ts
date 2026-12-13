import { z } from "zod"

export const createBotSchema = z.object({
  name: z.string().trim().min(1, "Give your bot a name.").max(120),
  avatar: z.string().min(1, "Choose an avatar."),
  job: z.string().trim().min(1, "Describe your bot's job.").max(120),
  instructions: z.string().max(2000),
})
