"use client"

import { startTransition, useActionState, useState, type FormEvent } from "react"
import { Plus, Shuffle } from "lucide-react"

import { createBot, type CreateBotState } from "@/actions/bot"
import { ChatAvatar } from "@/components/chat-avatar"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { createBotSchema } from "@/lib/schemas/bot"

const jobPresets = [
  {
    job: "Research assistant",
    instructions:
      "Research the topic, summarize key findings, cite reliable sources, and flag uncertainty.",
  },
  {
    job: "Code reviewer",
    instructions:
      "Review for correctness, security, and maintainability. Prioritize actionable findings with file and line references.",
  },
  {
    job: "Writing editor",
    instructions:
      "Improve clarity, structure, and tone while preserving the author's meaning. Explain substantial edits briefly.",
  },
  {
    job: "Tutor",
    instructions:
      "Teach step by step, ask questions to check understanding, and adapt explanations to the learner.",
  },
]

const initialState: CreateBotState = { success: false }

export function BotDialog({
  open: controlledOpen,
  onOpenChange,
  showTrigger = true,
}: {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  showTrigger?: boolean
} = {}) {
  const [internalOpen, setInternalOpen] = useState(false)
  const open = controlledOpen ?? internalOpen
  const setOpen = (nextOpen: boolean) => {
    if (controlledOpen === undefined) setInternalOpen(nextOpen)
    onOpenChange?.(nextOpen)
  }
  const [avatarSeed, setAvatarSeed] = useState("Ada")
  const [job, setJob] = useState(jobPresets[0].job)
  const [instructions, setInstructions] = useState(jobPresets[0].instructions)
  const [selectedPreset, setSelectedPreset] = useState(jobPresets[0].job)
  const [clientFieldErrors, setClientFieldErrors] = useState<
    CreateBotState["fieldErrors"]
  >({})
  const [state, formAction, isPending] = useActionState(
    async (previousState: CreateBotState, formData: FormData) => {
      const result = await createBot(previousState, formData)

      if (result.success) {
        startTransition(() => setOpen(false))
      }

      return result
    },
    initialState
  )

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const formData = new FormData(event.currentTarget)
    const result = createBotSchema.safeParse({
      name: formData.get("name"),
      avatar: formData.get("avatar"),
      job: formData.get("job"),
      instructions: formData.get("instructions"),
    })

    if (result.success) {
      setClientFieldErrors({})
      return
    }

    event.preventDefault()
    const fieldErrors: NonNullable<CreateBotState["fieldErrors"]> = {}

    for (const issue of result.error.issues) {
      const field = issue.path[0]
      if (
        (field === "name" || field === "job" || field === "instructions") &&
        !fieldErrors[field]
      ) {
        fieldErrors[field] = issue.message
      }
    }

    setClientFieldErrors(fieldErrors)
  }

  const fieldErrors = { ...state.fieldErrors, ...clientFieldErrors }

  function handlePresetChange(values: string[]) {
    const preset = values[0] ?? ""
    setSelectedPreset(preset)
    const selectedJob = jobPresets.find((item) => item.job === preset)
    if (selectedJob) {
      setJob(selectedJob.job)
      setInstructions(selectedJob.instructions)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {showTrigger && (
        <DialogTrigger render={<Button variant="secondary" />}>
          <Plus data-icon="inline-start" />
          Create a new bot
        </DialogTrigger>
      )}
      <DialogContent className="dark gap-0 p-0 sm:max-w-lg">
        <form action={formAction} onSubmit={handleSubmit}>
          <DialogHeader className="gap-1 px-4 pt-4 pb-3">
            <DialogTitle>New bot</DialogTitle>
            <DialogDescription>
              Give it a face, a name, and a job to do.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-4 px-4 pb-4">
            <ToggleGroup
              aria-label="Choose a job preset"
              value={selectedPreset ? [selectedPreset] : []}
              onValueChange={handlePresetChange}
              spacing={2}
              variant="outline"
              size="sm"
              className="w-full flex-wrap"
            >
              {jobPresets.map((preset) => (
                <ToggleGroupItem key={preset.job} value={preset.job}>
                  {preset.job}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>

            <Field
              orientation="horizontal"
              className="items-center justify-between"
            >
              <div className="flex min-w-0 items-center gap-3">
                <ChatAvatar
                  seed={avatarSeed}
                  className="size-10 shrink-0 rounded-lg"
                />
                <div className="flex flex-col gap-0.5">
                  <FieldTitle>Face</FieldTitle>
                  <p className="text-sm text-muted-foreground">
                    Shuffle until you find one you like.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAvatarSeed(crypto.randomUUID())}
              >
                <Shuffle data-icon="inline-start" />
                Shuffle
              </Button>
            </Field>
            <input type="hidden" name="avatar" value={avatarSeed} />

            <FieldGroup className="gap-4">
              <Field data-invalid={Boolean(fieldErrors.name)}>
                <FieldLabel htmlFor="bot-name">Name</FieldLabel>
                <Input
                  id="bot-name"
                  name="name"
                  aria-invalid={Boolean(fieldErrors.name)}
                  placeholder="Ada"
                  maxLength={120}
                  required
                  autoComplete="off"
                />
                <FieldError>{fieldErrors.name}</FieldError>
              </Field>
              <Field data-invalid={Boolean(fieldErrors.job)}>
                <FieldLabel htmlFor="bot-job">Job</FieldLabel>
                <Input
                  id="bot-job"
                  name="job"
                  aria-invalid={Boolean(fieldErrors.job)}
                  value={job}
                  onChange={(event) => {
                    const value = event.target.value
                    setJob(value)
                    setSelectedPreset(
                      jobPresets.find((preset) => preset.job === value)?.job ??
                        ""
                    )
                  }}
                  placeholder="Research assistant"
                  maxLength={120}
                  required
                />
                <FieldError>{fieldErrors.job}</FieldError>
              </Field>
              <Field data-invalid={Boolean(fieldErrors.instructions)}>
                <FieldLabel htmlFor="bot-instructions">
                  How it should work
                </FieldLabel>
                <Textarea
                  id="bot-instructions"
                  name="instructions"
                  aria-invalid={Boolean(fieldErrors.instructions)}
                  value={instructions}
                  onChange={(event) => setInstructions(event.target.value)}
                  placeholder="Answer briefly, cite sources, and ask before running anything destructive."
                  maxLength={2000}
                  rows={3}
                  className="min-h-20 resize-y"
                />
                <FieldError>{fieldErrors.instructions}</FieldError>
              </Field>
            </FieldGroup>

            {state.error && <FieldError>{state.error}</FieldError>}
          </div>

          <DialogFooter className="mx-0 mb-0 px-4 py-3">
            <DialogClose
              render={
                <Button type="button" variant="outline" disabled={isPending} />
              }
            >
              Cancel
            </DialogClose>
            <Button type="submit" disabled={isPending}>
              {isPending && <Spinner data-icon="inline-start" />}
              Create bot
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
