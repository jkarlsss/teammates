# Teammates

Teammates is a workspace for creating task-focused AI bots and working with them in direct or group chats. Each bot has its own role, instructions, avatar, persistent memory, and isolated Daytona computer environment.

## What it does

- Create bots with a name, job, instructions, and generated avatar.
- Chat with one bot or assemble a group of bots. Group members can hand work to a more suitable bot.
- Give each bot a persistent Daytona sandbox with file, terminal, Firefox, and desktop tools.
- Keep durable bot notes in the sandbox's `MEMORY.md` file.
- Stream Gemini responses through a Trigger.dev chat agent.
- Track AI token usage, estimated model cost, and sandbox time.
- Protect accounts and gate bot and chat features with Clerk's `pro` plan.

## Stack

- Next.js 16 and React 19
- Clerk for authentication and billing
- Neon Postgres and Drizzle ORM for application data
- Trigger.dev for streamed chat sessions and background agent runs
- Google Gemini through the AI SDK
- Daytona for persistent bot sandboxes
- AI Elements and Streamdown for the chat interface

## Requirements

- Node.js and npm
- A Clerk application with the `pro` billing plan configured
- A Neon Postgres database
- A Trigger.dev project
- A Daytona project API key
- A Google Generative AI API key

## Local setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env.local` in the repository root and add the credentials for your services:

   ```dotenv
   NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
   CLERK_SECRET_KEY=
   DATABASE_URL=
   DATABASE_URL_UNPOOLED=
   GOOGLE_GENERATIVE_AI_API_KEY=
   TRIGGER_SECRET_KEY=
   DAYTONA_API_KEY=
   # Optional when using a custom Daytona API endpoint
   DAYTONA_API_URL=
   ```

   `DATABASE_URL` is used by the application. Drizzle migrations use `DATABASE_URL_UNPOOLED`. Clerk's sign-in and sign-up URL variables can also be set if your Clerk configuration needs custom routes.

3. Apply the existing database migrations:

   ```bash
   npm run db:migrate
   ```

4. Start the Trigger.dev development worker in one terminal:

   ```bash
   npx trigger.dev@latest dev
   ```

5. Start the Next.js app in another terminal:

   ```bash
   npm run dev
   ```

Open the local URL printed by Next.js. Chat and sandbox features need their corresponding service credentials and running Trigger.dev worker.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk client configuration. |
| `CLERK_SECRET_KEY` | Clerk server authentication and billing. |
| `DATABASE_URL` | Neon Postgres connection used by the app. |
| `DATABASE_URL_UNPOOLED` | Direct database connection used by Drizzle migrations. |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Google Gemini access for AI responses. |
| `TRIGGER_SECRET_KEY` | Authenticates the Trigger.dev runtime. Use a development key locally and in Preview; Production needs the Trigger.dev production key. |
| `DAYTONA_API_KEY` | Creates and operates bot sandboxes. |
| `DAYTONA_API_URL` | Optional custom Daytona API endpoint. |

Keep secrets in `.env.local` or your deployment provider's secret store. Do not commit credential values.

## Useful commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server. |
| `npm run build` | Create a production build. |
| `npm run start` | Serve the production build. |
| `npm run lint` | Run ESLint across the project. |
| `npm run typecheck` | Run TypeScript without emitting files. |
| `npm run db:generate` | Generate a migration from the Drizzle schema. |
| `npm run db:migrate` | Apply migrations using `DATABASE_URL_UNPOOLED`. |
| `npm run db:studio` | Open Drizzle Studio. |
| `npm run daytona:smoke` | Check Daytona sandbox access. |
| `npm run daytona:browser:check` | Check Daytona browser access. |
| `npm run daytona:chat-routing:check` | Check chat tool routing. |
| `npm run bot-memory:check` | Check bot memory path handling. |

## Project layout

- `app/` — Next.js routes, layouts, and server actions.
- `components/` — Chat UI, bot and chat controls, and AI Elements.
- `lib/db/schema.ts` — Drizzle database schema.
- `lib/` — Database access, billing, usage, Daytona integration, and bot memory.
- `trigger/` — The chat agent, tool definitions, and chat routing.
- `drizzle/` — Generated SQL migrations and migration metadata.
- `scripts/` — Smoke checks and focused project checks.
