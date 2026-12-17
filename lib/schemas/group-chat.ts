import { z } from "zod"

export const createGroupChatSchema = z.object({
  name: z.string().trim().min(1, "Give your group chat a name.").max(100),
  botIds: z
    .array(z.string().min(1))
    .min(2, "Choose at least two bots.")
    .refine(
      (botIds) => new Set(botIds).size === botIds.length,
      "Choose each bot only once."
    ),
})

export const updateGroupChatSchema = createGroupChatSchema
