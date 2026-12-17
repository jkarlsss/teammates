"use client"

import {
  startTransition,
  useActionState,
  useState,
  type FormEvent,
} from "react"
import { useRouter } from "next/navigation"
import { Trash2, UsersRound } from "lucide-react"

import {
  deleteGroupChat,
  updateGroupChat,
  type UpdateGroupChatState,
} from "@/actions/group-chat"
import { ChatAvatar } from "@/components/chat-avatar"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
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
  FieldLegend,
  FieldSet,
} from "@/components/ui/field"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { toast } from "@/components/ui/toast"
import { usePlanUpgradeToast } from "@/components/plan-upgrade-toast"
import { updateGroupChatSchema } from "@/lib/schemas/group-chat"

type BotOption = { id: string; name: string; avatar: string }
type GroupMember = BotOption

const initialState: UpdateGroupChatState = { success: false }

export function GroupChatEditDialog({
  chatId,
  name,
  members,
  bots,
  open,
  onOpenChange,
}: {
  chatId: string
  name: string
  members: GroupMember[]
  bots: BotOption[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const router = useRouter()
  const showPlanUpgradeToast = usePlanUpgradeToast()
  const [groupName, setGroupName] = useState(name)
  const [selectedBotIds, setSelectedBotIds] = useState(
    members.map((member) => member.id)
  )
  const [clientErrors, setClientErrors] = useState<
    UpdateGroupChatState["fieldErrors"]
  >({})
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [isDeletePending, setIsDeletePending] = useState(false)
  const [state, formAction, isPending] = useActionState(
    async (previousState: UpdateGroupChatState, formData: FormData) => {
      const result = await updateGroupChat(previousState, chatId, formData)
      if (result.success) {
        toast.add({ title: "Group chat updated.", type: "success" })
        startTransition(() => onOpenChange(false))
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
    const parsed = updateGroupChatSchema.safeParse({
      name: formData.get("name"),
      botIds: formData.getAll("botIds"),
    })

    if (parsed.success) {
      setClientErrors({})
      return
    }

    event.preventDefault()
    const errors: NonNullable<UpdateGroupChatState["fieldErrors"]> = {}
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

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setGroupName(name)
      setSelectedBotIds(members.map((member) => member.id))
      setClientErrors({})
    }
    onOpenChange(nextOpen)
  }

  async function handleDelete() {
    if (isDeletePending) return

    setIsDeletePending(true)
    try {
      const result = await deleteGroupChat(chatId)
      if (!result.success) {
        toast.add({
          title:
            result.error ??
            "We couldn't delete this group chat. Please try again.",
          type: "error",
        })
        return
      }

      toast.add({ title: "Group chat deleted.", type: "success" })
      setDeleteConfirmOpen(false)
      onOpenChange(false)
      router.replace("/")
    } catch {
      toast.add({
        title: "We couldn't delete this group chat. Please try again.",
        type: "error",
      })
    } finally {
      setIsDeletePending(false)
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="dark gap-0 p-0 sm:max-w-lg">
          <form action={formAction} onSubmit={handleSubmit}>
            <DialogHeader className="gap-1 px-4 pt-4 pb-3">
              <DialogTitle>Edit group chat</DialogTitle>
              <DialogDescription>
                Change the group name or choose which bots are included.
              </DialogDescription>
            </DialogHeader>
            <FieldGroup className="px-4 pb-4">
              <Field data-invalid={Boolean(fieldErrors.name)}>
                <FieldLabel htmlFor="edit-group-chat-name">Name</FieldLabel>
                <Input
                  id="edit-group-chat-name"
                  name="name"
                  value={groupName}
                  onChange={(event) => {
                    setGroupName(event.currentTarget.value)
                    setClientErrors((current) => ({
                      ...current,
                      name: undefined,
                    }))
                  }}
                  aria-invalid={Boolean(fieldErrors.name)}
                />
                {fieldErrors.name && (
                  <FieldError>{fieldErrors.name}</FieldError>
                )}
              </Field>
              <FieldSet>
                <FieldLegend variant="label">Members</FieldLegend>
                <FieldGroup className="gap-2">
                  {bots.map((bot) => (
                    <Field
                      key={bot.id}
                      orientation="horizontal"
                      data-invalid={Boolean(fieldErrors.botIds)}
                    >
                      <Checkbox
                        id={`edit-group-bot-${bot.id}`}
                        name="botIds"
                        value={bot.id}
                        checked={selectedBotIds.includes(bot.id)}
                        onCheckedChange={(checked) => {
                          setSelectedBotIds((current) =>
                            checked === true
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
                        htmlFor={`edit-group-bot-${bot.id}`}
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
            <DialogFooter className="mx-0 mb-0 flex-row justify-between">
              <Button
                type="button"
                variant="destructive"
                onClick={() => setDeleteConfirmOpen(true)}
                disabled={isPending || isDeletePending}
              >
                <Trash2 data-icon="inline-start" />
                Delete group
              </Button>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={isPending || isDeletePending}>
                  {isPending ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <UsersRound data-icon="inline-start" />
                  )}
                  Save changes
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this group chat?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes the group chat from your chats. You won’t be able to
              reopen this conversation.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletePending}>
              Cancel
            </AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={isDeletePending}
            >
              {isDeletePending && <Spinner data-icon="inline-start" />}
              Delete group
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
