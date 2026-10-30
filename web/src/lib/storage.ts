const SETTINGS_KEY = "voice-chat:settings"
const API_KEY = "voice-chat:api-key"
const MODELS_KEY = "voice-chat:models"
const THEME_KEY = "voice-chat:theme"

export function readJson<T>(key: string, fallback: T): T {
  try {
    const value = window.localStorage.getItem(key)
    return value ? (JSON.parse(value) as T) : fallback
  } catch {
    return fallback
  }
}

export function writeJson(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Local storage can be unavailable in private modes; the app still works.
  }
}

export function readSession(key: string): string {
  try {
    return window.sessionStorage.getItem(key) ?? ""
  } catch {
    return ""
  }
}

export function writeSession(key: string, value: string) {
  try {
    if (value) window.sessionStorage.setItem(key, value)
    else window.sessionStorage.removeItem(key)
  } catch {
    // Ignore storage failures.
  }
}

export function readTheme(): "light" | "dark" | null {
  try {
    const value = window.localStorage.getItem(THEME_KEY)
    return value === "light" || value === "dark" ? value : null
  } catch {
    return null
  }
}

export function writeTheme(theme: "light" | "dark") {
  try {
    window.localStorage.setItem(THEME_KEY, theme)
  } catch {
    // Ignore storage failures.
  }
}

export { SETTINGS_KEY, API_KEY, MODELS_KEY, THEME_KEY }
