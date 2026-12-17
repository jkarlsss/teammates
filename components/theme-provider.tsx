"use client"

import * as React from "react"

type Theme = "light" | "dark" | "system"
type ResolvedTheme = Exclude<Theme, "system">

type ThemeContextValue = {
  resolvedTheme: ResolvedTheme
  setTheme: (theme: Theme) => void
}

const ThemeContext = React.createContext<ThemeContextValue | null>(null)

function useTheme() {
  const context = React.useContext(ThemeContext)

  if (!context) {
    throw new Error("useTheme must be used within ThemeProvider.")
  }

  return context
}

function getInitialTheme(): Theme {
  if (typeof window === "undefined") return "system"

  try {
    const stored = window.localStorage.getItem("theme")
    return stored === "light" || stored === "dark" || stored === "system"
      ? stored
      : "system"
  } catch {
    return "system"
  }
}

function ThemeProvider({ children }: React.PropsWithChildren) {
  const [theme, setThemeState] = React.useState<Theme>(getInitialTheme)
  const [resolvedTheme, setResolvedTheme] = React.useState<ResolvedTheme>("light")

  const setTheme = React.useCallback((theme: Theme) => {
    try {
      window.localStorage.setItem("theme", theme)
    } catch {
      // Keep the in-memory preference if storage is unavailable.
    }

    setThemeState(theme)
  }, [])

  React.useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)")

    const apply = () => {
      const resolved =
        theme === "system" ? (media.matches ? "dark" : "light") : theme
      document.documentElement.classList.toggle("dark", resolved === "dark")
      document.documentElement.style.colorScheme = resolved
      setResolvedTheme(resolved)
    }

    apply()
    media.addEventListener("change", apply)
    return () => {
      media.removeEventListener("change", apply)
    }
  }, [theme])

  React.useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== "theme") return
      setThemeState(
        event.newValue === "light" || event.newValue === "dark"
          ? event.newValue
          : "system"
      )
    }

    window.addEventListener("storage", handleStorage)
    return () => window.removeEventListener("storage", handleStorage)
  }, [])

  return (
    <ThemeContext.Provider value={{ resolvedTheme, setTheme }}>
      <ThemeHotkey />
      {children}
    </ThemeContext.Provider>
  )
}

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false
  }

  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  )
}

function ThemeHotkey() {
  const theme = React.useContext(ThemeContext)
  if (!theme) throw new Error("ThemeHotkey must be inside ThemeProvider.")
  const { resolvedTheme, setTheme } = theme

  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat) {
        return
      }

      if (event.metaKey || event.ctrlKey || event.altKey) {
        return
      }

      if (event.key.toLowerCase() !== "d") {
        return
      }

      if (isTypingTarget(event.target)) {
        return
      }

      setTheme(resolvedTheme === "dark" ? "light" : "dark")
    }

    window.addEventListener("keydown", onKeyDown)

    return () => {
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [resolvedTheme, setTheme])

  return null
}

export { ThemeProvider, useTheme }
