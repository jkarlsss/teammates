import { config } from "dotenv"
import { Daytona } from "@daytona/sdk"
import { stat } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"

import {
  createFirefoxScreenshotScript,
  FIREFOX_AUTOMATION_PYTHON,
  getDaytonaDisplay,
  ensureFirefoxExecutable,
  ensureFirefoxWebDriver,
} from "../lib/daytona-browser.js"

config({ path: ".env.local" })

if (!process.env.DAYTONA_API_KEY) {
  throw new Error(
    "DAYTONA_API_KEY is missing. Create a project key at https://app.daytona.com/dashboard/keys and add it to .env.local."
  )
}

const daytona = new Daytona()
let sandbox: Awaited<ReturnType<typeof daytona.v2.create>> | undefined

try {
  sandbox = await daytona.v2.create({
    lifecyclePolicy: { timeoutSeconds: 300, onTimeout: "delete" },
  })
  await sandbox.wait({ until: "started", timeoutSeconds: 60 })
  console.log(
    `Sandbox image=${JSON.stringify(sandbox.image)} class=${sandbox.sandboxClass ?? "unknown"}.`
  )

  const environment = await sandbox.process.run(
    "printf 'os='; . /etc/os-release && printf '%s\\n' \"$PRETTY_NAME\"; printf 'user='; id -un; printf 'DISPLAY=%s\\n' \"$DISPLAY\"; printf 'XAUTHORITY=%s\\n' \"$XAUTHORITY\"; ps -eo pid,ppid,args | grep -E '[X]vfb|[X]org|[X]wayland|xfce'; find /tmp /run /var/run -maxdepth 4 -type s -name 'X*' -print 2>/dev/null; command -v apt-get",
    { timeoutSeconds: 15 }
  )
  console.log(environment.output)

  const desktop = await sandbox.computerUse.start()
  console.log(`Desktop start: ${desktop.message}`)
  const desktopEnvironment = await sandbox.process.run(
    "ps -eo pid,ppid,args | grep -E '[X]vfb|[X]org|[X]wayland|xfce'",
    { timeoutSeconds: 15 }
  )
  console.log(desktopEnvironment.output)
  const display = await getDaytonaDisplay(sandbox)
  console.log(`Resolved Daytona display=${display}.`)

  const firefox = await ensureFirefoxExecutable(sandbox)
  if (!firefox.success) {
    throw new Error(`${firefox.error}\n${firefox.details}`)
  }
  const webDriver = await ensureFirefoxWebDriver(sandbox)
  if (!webDriver.success) {
    throw new Error(`${webDriver.error}\n${webDriver.details}`)
  }

  const visibleFirefox = await sandbox.process.start(
    { argv: [firefox.executable, "--new-window", "https://www.youtube.com"] },
    { name: "firefox-desktop-diagnostic", env: { DISPLAY: display, MOZ_ENABLE_WAYLAND: "0" } }
  )
  await new Promise((resolve) => setTimeout(resolve, 3_000))
  const visibleStatus = await visibleFirefox.get()
  if (visibleStatus.state !== "running") {
    const logs = await visibleFirefox.logs()
    throw new Error(
      `Visible Firefox failed (state ${visibleStatus.state}): ${logs.items.map(({ data }) => data).join("")}`
    )
  }
  await visibleFirefox.kill()

  const sandboxScreenshotPath = "/tmp/daytona-firefox-smoke.jpg"
  const sandboxScriptPath = "/tmp/daytona-firefox-smoke.py"
  await sandbox.fs.writeText(
    sandboxScriptPath,
    createFirefoxScreenshotScript(),
    { atomic: true }
  )
  const capture = await sandbox.process.run(
    {
      argv: [
        FIREFOX_AUTOMATION_PYTHON,
        sandboxScriptPath,
        "https://www.youtube.com/results?search_query=elon+musk",
        sandboxScreenshotPath,
      ],
    },
    { timeoutSeconds: 90, executionTimeoutSeconds: 90 }
  )
  if (capture.exitCode !== 0) {
    throw new Error(`Firefox capture failed (exit ${capture.exitCode}):\n${capture.output}`)
  }

  const screenshotPath = join(tmpdir(), "daytona-firefox-diagnostic.jpg")
  await sandbox.fs.downloadFile(sandboxScreenshotPath, screenshotPath)
  const screenshotSize = (await stat(screenshotPath)).size
  if (screenshotSize === 0) throw new Error("Firefox screenshot file was empty.")
  console.log("Firefox WebDriver loaded YouTube video results.")
  console.log(`Screenshot captured (${screenshotSize} bytes).`)
  console.log(`Diagnostic image saved to ${screenshotPath}.`)
} finally {
  try {
    if (sandbox) {
      await sandbox.fs.remove("/tmp/daytona-firefox-smoke.py").catch(() => {})
      await sandbox.fs.remove("/tmp/daytona-firefox-smoke.jpg").catch(() => {})
      await daytona.v2.delete(sandbox.id)
      console.log("Diagnostic sandbox deleted.")
    }
  } finally {
    await daytona.close()
  }
}
