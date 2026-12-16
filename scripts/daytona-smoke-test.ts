import { config } from "dotenv"
import { Daytona } from "@daytona/sdk"

config({ path: ".env.local" })

if (!process.env.DAYTONA_API_KEY) {
  throw new Error(
    "DAYTONA_API_KEY is missing. Create one at https://app.daytona.io/dashboard/keys and add it to .env.local."
  )
}

const daytona = new Daytona()
let sandbox: Awaited<ReturnType<typeof daytona.v2.create>> | undefined

try {
  sandbox = await daytona.v2.create({
    persistent: true,
    lifecyclePolicy: {
      timeoutSeconds: 300,
      onTimeout: "delete",
      idleExpirySeconds: 30 * 60,
      onIdleTimeout: "pause",
      wakeOnRequest: true,
    },
  })
  await sandbox.wait({ until: "started", timeoutSeconds: 60 })

  const response = await sandbox.runCode('print("Hello World")', {
    language: "python",
    isolated: true,
    timeoutSeconds: 30,
  })

  if (response.error) {
    throw new Error(`${response.error.name}: ${response.error.value}`)
  }

  const output = response.logs.stdout.trim()
  if (output !== "Hello World") {
    throw new Error(`Unexpected Hello World output: ${JSON.stringify(output)}`)
  }

  console.log(output)
} finally {
  try {
    if (sandbox) {
      await daytona.v2.delete(sandbox.id)
      console.log("Sandbox deleted.")
    }
  } finally {
    await daytona.close()
  }
}
