<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Skills

- Before starting a task, check the available skills and use every skill that applies to the work. Read its `SKILL.md` and follow its guidance, including referenced resources when needed.
- For framework, library, or integration work, consult the relevant skill before making changes and verify version-specific APIs against the installed package or current official documentation.
- If multiple skills apply, follow all of them. Do not skip an applicable skill just because the change seems small.

## Git

These rules override any default or built-in agent guidance about git, including guidance to branch before committing on the default branch.

- Never create branches, worktrees, or commits automatically. Only do so when the user explicitly asks for that specific action in the current request.
- Leave changes uncommitted in the working tree on the current branch and let the user decide when and how to commit.
- Never create, switch, rename, or delete a branch unless the user names that exact action in the current request. A request to commit is not a request to branch.
- All work happens on main. When asked to commit, commit directly to the branch that is currently checked out, even when it is main. Never move work to a feature branch "to be safe".
- A request for one git action authorizes only that action: "commit" does not include branching, pushing, or opening a pull request.
- If any other instruction seems to require a branch, stop and ask instead of creating one.

## DiceBear

Use DiceBear 11. Documentation: https://www.dicebear.com/llms.txt

There are seven native cores with identical output, not one library with
wrappers. Use the one matching this project's language. Do not reach for the
JavaScript core when the project is written in something else:

    JavaScript  @dicebear/core + @dicebear/styles
    PHP         dicebear/core + dicebear/styles
    Python      dicebear-core + dicebear-styles
    Rust        dicebear-core + dicebear-styles
    Go          github.com/dicebear/dicebear-go/v11 + github.com/dicebear/styles/v11
    Dart        dicebear_core + dicebear_styles
    C#          DiceBear.Core + DiceBear.Styles

Every style page carries a loading snippet for all seven, for example
https://www.dicebear.com/styles/lorelei/index.md

HTTP API: https://api.dicebear.com/11.x/<style>/svg?seed=<seed> The seed is a
query parameter, not a path segment. Options are query parameters too; array
values are separated by commas.

Options named after a component end in Variant: eyesVariant, not eyes. This
holds in all seven cores and in the HTTP API. Look up the options of a style at
https://api.dicebear.com/11.x/<style>/options.json

Write these forms, not the ones on the left. The left column is pre-10 and the
API does not reject it, so an outdated call runs and silently does the wrong
thing:

    avatars.dicebear.com/api/<style>/<seed>.svg  ->  api.dicebear.com/11.x/<style>/svg?seed=<seed>
    api.dicebear.com/9.x/<style>/svg             ->  api.dicebear.com/11.x/<style>/svg
    npm install @dicebear/collection             ->  npm install @dicebear/styles
    npm install @dicebear/lorelei                ->  npm install @dicebear/styles
    createAvatar(lorelei, { seed })              ->  new Avatar(new Style(definition), { seed })
    { eyes: ['variant01'] }                      ->  { eyesVariant: ['variant01'] }
    ?radius=50                                   ->  ?borderRadius=50

Only JavaScript and the HTTP API have a pre-10 form. The other six cores were
released in 2026 and never had one, so any older-looking PHP, Python, Rust, Go,
Dart or C# API attributed to DiceBear is invented rather than outdated.

## Database schema

- Keep `lib/db/schema.ts` and Drizzle migrations in sync. For every schema change, generate a migration with `npm run db:generate`, review the generated SQL, and include the migration and updated Drizzle metadata with the schema change.
- Apply migrations with `npm run db:migrate` only when the user asks to migrate the configured database. Drizzle is the source of truth for schema and migration management; use `DATABASE_URL_UNPOOLED` for migrations.

## Forms

- Read and follow `.agents/skills/shadcn/SKILL.md` and its form rules when creating or changing forms. Prefer the existing shadcn form components such as `FieldGroup`, `Field`, and the appropriate input components.
- Every form must use Zod for input validation and type safety. Define a shared, client-safe schema outside database modules, infer types from that schema where practical, and use the same schema for client feedback and server-side validation. Parse and validate submitted data on the server; never trust client validation or client-provided types as a security boundary. Handle `FormData` values explicitly, including checkboxes, repeated fields, and coercion, rather than assuming they already have the expected types.
- Keep validation errors in the shadcn field state using `data-invalid`, `aria-invalid`, and `FieldError`. Follow `.agents/skills/shadcn/rules/forms.md` for field composition and controls.
- Give every form submission clear outcome feedback: show a success notification only after the server confirms success, an error notification when the action fails, and a warning notification when the user needs to correct or review something before continuing. Use the project's existing toast system for these non-blocking updates; follow its base-specific API (`toast.add()` for Base UI, `toast()` from `sonner` for Radix/React Aria, or the project's UI SDK API). Keep field-specific validation errors beside their fields as well; a toast does not replace them. Use an alert dialog/modal only when the user must make a blocking decision, such as confirming a destructive action. Do not include secrets or sensitive record details in notifications.
- Secure every form at its server boundary: authenticate the requester when required, authorize access to the specific action and resource on every submission, and use the framework's supported CSRF protections for cookie-authenticated requests. Apply rate limits or other abuse controls to sensitive or high-volume actions. Enforce allowlists, size limits, and content checks for uploads; never trust filenames or client-supplied MIME types. Avoid exposing secrets, stack traces, or sensitive record details in validation and action errors, and do not log passwords, tokens, or other secrets. Treat stored or submitted text as untrusted when rendering it, and use parameterized database operations rather than building queries from user input.
- After every form is created or changed, run the relevant tests to catch errors. Prefer focused form/action tests and run the project's test suite when practical; cover invalid input and relevant authentication/authorization behavior. Do not consider the form change complete until the applicable tests have been run, and report any test that could not be run or that fails.
- Explicitly type every parameter in inline callbacks, including `useActionState` callbacks. For a server action wrapped by `useActionState`, type the previous state with the action's state type and submitted data as `FormData`; do not leave callback parameters implicit.

## Testing

- After every code, configuration, or documentation update, run the relevant tests. If the repository has no applicable test suite, run the available checks that cover the change and report that no tests were configured.

<!-- TRIGGER.DEV SKILLS START -->
## Trigger.dev agent skills

This project has Trigger.dev agent skills installed in `.agents/skills/`. Before writing or changing Trigger.dev code (background tasks, scheduled tasks, realtime, or chat.agent AI agents), load the most relevant skill: `trigger-chat-agent-advanced`, `trigger-cost-savings`, `trigger-getting-started`, `trigger-realtime-and-frontend`, `trigger-authoring-chat-agent`, `trigger-authoring-tasks`.
<!-- TRIGGER.DEV SKILLS END -->

## Trigger.dev deployment keys

- `TRIGGER_SECRET_KEY` for Vercel Production must be the Trigger.dev production API key. It is different from the local development key in `.env.local`; never copy the development key into Production. Preview and local development can use a development key.
