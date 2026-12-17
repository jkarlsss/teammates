"use client"

import {
  startTransition,
  useActionState,
  useState,
  type FormEvent,
} from "react"
import { useRouter } from "next/navigation"
import { UsersRound } from "lucide-react"

import {
  createGroupChat,
  type CreateGroupChatState,
} from "@/actions/group-chat"
import { ChatAvatar } from "@/components/chat-avatar"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSet,
  FieldLegend,
} from "@/components/ui/field"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { usePlanUpgradeToast } from "@/components/plan-upgrade-toast"
import { createGroupChatSchema } from "@/lib/schemas/group-chat"

type BotOption = { id: string; name: string; avatar: string }
const initialState: CreateGroupChatState = { success: false }

export function GroupChatDialog({
  bots,
  open,
  onOpenChange,
}: {
  bots: BotOption[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const router = useRouter()
  const showPlanUpgradeToast = usePlanUpgradeToast()
  const [name, setName] = useState("")
  const [selectedBotIds, setSelectedBotIds] = useState<string[]>([])
  const [clientErrors, setClientErrors] = useState<
    CreateGroupChatState["fieldErrors"]
  >({})
  const [state, formAction, isPending] = useActionState(
    async (previousState: CreateGroupChatState, formData: FormData) => {
      const result = await createGroupChat(previousState, formData)
      if (result.success && result.chatId) {
        toast.add({ title: "Group chat created.", type: "success" })
        startTransition(() => {
          onOpenChange(false)
          router.push(`/chats/${result.chatId}`)
        })
      } else if (result.upgradeRequired) {
        showPlanUpgradeToast()
      } else if (result.error) {
        toast.add({ title: result.error, type: "error" })
      }
      return result
    },
    initialState
  )

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const formData = new FormData(event.currentTarget)
    const parsed = createGroupChatSchema.safeParse({
      name: formData.get("name"),
      botIds: formData
        .getAll("botIds")
        .filter((value): value is string => typeof value === "string"),
    })
    if (parsed.success) {
      setClientErrors({})
      return
    }
    event.preventDefault()
    const errors: NonNullable<CreateGroupChatState["fieldErrors"]> = {}
    for (const issue of parsed.error.issues) {
      const field = issue.path[0]
      if ((field === "name" || field === "botIds") && !errors[field]) {
        errors[field] = issue.message
      }
    }
    setClientErrors(errors)
    toast.add({ title: "Review the highlighted fields.", type: "warning" })
  }

  const fieldErrors = { ...state.fieldErrors, ...clientErrors }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) {
          setName("")
          setSelectedBotIds([])
          setClientErrors({})
        }
        onOpenChange(nextOpen)
      }}
    >
      <DialogContent className="dark gap-0 p-0 sm:max-w-lg">
        <form action={formAction} onSubmit={handleSubmit}>
          <DialogHeader className="gap-1 px-4 pt-4 pb-3">
            <DialogTitle>New group chat</DialogTitle>
            <DialogDescription>
              Name the group and pick which bots are in it.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="px-4 pb-4">
            <Field data-invalid={Boolean(fieldErrors.name)}>
              <FieldLabel htmlFor="group-chat-name">Name</FieldLabel>
              <Input
                id="group-chat-name"
                name="name"
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
                placeholder="Weekend plans"
                aria-invalid={Boolean(fieldErrors.name)}
              />
              {fieldErrors.name && <FieldError>{fieldErrors.name}</FieldError>}
            </Field>
            <FieldSet>
              <FieldLegend variant="label">Bots</FieldLegend>
              <FieldGroup className="gap-2">
                {bots.map((bot) => (
                  <Field
                    key={bot.id}
                    orientation="horizontal"
                    data-invalid={Boolean(fieldErrors.botIds)}
                  >
                    <Checkbox
                      id={`group-bot-${bot.id}`}
                      name="botIds"
                      value={bot.id}
                      checked={selectedBotIds.includes(bot.id)}
                      onCheckedChange={(checked) => {
                        setSelectedBotIds((current) =>
                          checked
                            ? [...current, bot.id]
                            : current.filter((id) => id !== bot.id)
                        )
                        setClientErrors((current) => ({
                          ...current,
                          botIds: undefined,
                        }))
                      }}
                      aria-invalid={Boolean(fieldErrors.botIds)}
                    />
                    <FieldLabel
                      htmlFor={`group-bot-${bot.id}`}
                      className="flex min-w-0 items-center gap-3 font-normal"
                    >
                      <ChatAvatar
                        seed={bot.avatar}
                        className="size-6 shrink-0"
                      />
                      <span className="truncate">{bot.name}</span>
                    </FieldLabel>
                  </Field>
                ))}
              </FieldGroup>
              {fieldErrors.botIds && (
                <FieldError>{fieldErrors.botIds}</FieldError>
              )}
            </FieldSet>
          </FieldGroup>
          <DialogFooter className="mx-0 mb-0 flex-row">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <UsersRound data-icon="inline-start" />
              )}
              Create group
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
