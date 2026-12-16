import type { Daytona } from "@daytona/sdk"

type DaytonaSandbox = Awaited<ReturnType<Daytona["v2"]["get"]>>

const FIREFOX_LOOKUP = "command -v firefox || command -v firefox-esr || true"
const DAYTONA_DISPLAY_LOOKUP =
  "for socket in /tmp/.X11-unix/X*; do if [ -S \"$socket\" ]; then basename \"$socket\"; fi; done | sort -V | head -n 1"
const MAX_ERROR_DETAILS = 20_000
export const FIREFOX_AUTOMATION_PYTHON =
  "/tmp/teammates-firefox-venv/bin/python"

export type FirefoxExecutableResult =
  | { success: true; executable: string }
  | { success: false; error: string; details: string }

export type FirefoxWebDriverResult =
  | { success: true }
  | { success: false; error: string; details: string }

export async function getDaytonaDisplay(sandbox: DaytonaSandbox): Promise<string> {
  const result = await sandbox.process.run(DAYTONA_DISPLAY_LOOKUP, {
    timeoutSeconds: 10,
  })
  const socketName = result.stdout.trim()

  if (result.exitCode !== 0 || !/^X\d+$/.test(socketName)) {
    throw new Error(
      "Daytona desktop is ready, but its X display socket could not be found."
    )
  }

  return `:${socketName.slice(1)}`
}

export function createFirefoxScreenshotScript(): string {
  return [
    "import sys",
    "from urllib.parse import urlparse",
    "from selenium import webdriver",
    "from selenium.webdriver.firefox.options import Options",
    "from selenium.webdriver.support.ui import WebDriverWait",
    "",
    "url, output_path = sys.argv[1:3]",
    "options = Options()",
    "options.add_argument('-headless')",
    "driver = webdriver.Firefox(options=options)",
    "try:",
    "    driver.set_window_size(1280, 720)",
    "    driver.get(url)",
    "    WebDriverWait(driver, 25).until(",
    "        lambda browser: browser.execute_script('return document.readyState') == 'complete'",
    "    )",
    "    if urlparse(url).hostname in ('youtube.com', 'www.youtube.com', 'm.youtube.com'):",
    "        WebDriverWait(driver, 25).until(",
    "            lambda browser: browser.find_elements('css selector', 'ytd-video-renderer')",
    "        )",
    "    else:",
    "        import time",
    "        time.sleep(2)",
    "    driver.save_screenshot(output_path)",
    "finally:",
    "    driver.quit()",
    "",
  ].join("\n")
}

function limited(value: string): string {
  return value.length > MAX_ERROR_DETAILS
    ? `${value.slice(0, MAX_ERROR_DETAILS)}\n… output truncated`
    : value
}

export async function ensureFirefoxExecutable(
  sandbox: DaytonaSandbox
): Promise<FirefoxExecutableResult> {
  let lookup

  try {
    lookup = await sandbox.process.run(FIREFOX_LOOKUP, { timeoutSeconds: 10 })
  } catch (error) {
    return {
      success: false,
      error: "Could not check whether Firefox is installed in this sandbox.",
      details: limited(error instanceof Error ? error.message : String(error)),
    }
  }

  let executable = lookup.stdout.trim()
  if (executable) return { success: true, executable }

  let installOutput = ""
  try {
    const install = await sandbox.process.run(
      "apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y firefox-esr",
      { timeoutSeconds: 300, executionTimeoutSeconds: 300 }
    )
    installOutput = install.output

    if (install.exitCode !== 0) {
      return {
        success: false,
        error: "Firefox is missing and could not be installed in this sandbox.",
        details: limited(installOutput),
      }
    }
  } catch (error) {
    return {
      success: false,
      error: "Firefox is missing and could not be installed in this sandbox.",
      details: limited(error instanceof Error ? error.message : String(error)),
    }
  }

  try {
    lookup = await sandbox.process.run(FIREFOX_LOOKUP, { timeoutSeconds: 10 })
  } catch (error) {
    return {
      success: false,
      error:
        "Firefox ESR was installed, but its executable could not be checked.",
      details: limited(error instanceof Error ? error.message : String(error)),
    }
  }

  executable = lookup.stdout.trim()
  if (!executable) {
    return {
      success: false,
      error:
        "Firefox ESR installation completed, but no Firefox executable was found.",
      details: limited(installOutput || lookup.output),
    }
  }

  return { success: true, executable }
}

export async function ensureFirefoxWebDriver(
  sandbox: DaytonaSandbox
): Promise<FirefoxWebDriverResult> {
  try {
    const check = await sandbox.process.run(
      `${FIREFOX_AUTOMATION_PYTHON} -c 'import selenium'`,
      { timeoutSeconds: 10 }
    )
    if (check.exitCode === 0) return { success: true }
  } catch {
    // Install Selenium below if Python or the package is not available.
  }

  try {
    const install = await sandbox.process.run(
      `apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y python3-venv && /usr/bin/python3 -m venv /tmp/teammates-firefox-venv && ${FIREFOX_AUTOMATION_PYTHON} -m pip install --no-cache-dir selenium`,
      { timeoutSeconds: 420, executionTimeoutSeconds: 420 }
    )
    if (install.exitCode !== 0) {
      return {
        success: false,
        error: "Firefox screenshot automation could not be installed.",
        details: limited(install.output),
      }
    }
  } catch (error) {
    return {
      success: false,
      error: "Firefox screenshot automation could not be installed.",
      details: limited(error instanceof Error ? error.message : String(error)),
    }
  }

  try {
    const check = await sandbox.process.run(
      `${FIREFOX_AUTOMATION_PYTHON} -c 'import selenium'`,
      { timeoutSeconds: 10 }
    )
    if (check.exitCode === 0) return { success: true }

    return {
      success: false,
      error: "Selenium installation completed, but Python could not import it.",
      details: limited(check.output),
    }
  } catch (error) {
    return {
      success: false,
      error: "Selenium installation completed, but Python could not import it.",
      details: limited(error instanceof Error ? error.message : String(error)),
    }
  }
}
