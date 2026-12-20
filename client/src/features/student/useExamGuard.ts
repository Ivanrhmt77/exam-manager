import { useCallback, useEffect, useRef, useState } from "react"

const BLOCKED_KEYS = new Set(["a", "c", "p", "s", "u", "v", "x"])

function isFullscreen() {
  return document.fullscreenElement !== null
}

export function enterFullscreen() {
  if (!document.fullscreenEnabled || isFullscreen()) return Promise.resolve()
  return document.documentElement.requestFullscreen().catch(() => undefined)
}

export function leaveFullscreen() {
  return isFullscreen() ? document.exitFullscreen().catch(() => undefined) : Promise.resolve()
}

export function useExamGuard(enabled: boolean, strict: boolean, onViolation: () => void) {
  const [fullscreen, setFullscreen] = useState(isFullscreen)
  const [visible, setVisible] = useState(() => document.visibilityState === "visible")
  const [focused, setFocused] = useState(() => document.hasFocus())
  const [entered, setEntered] = useState(isFullscreen)
  const finishing = useRef(false)
  const violation = useRef(onViolation)

  useEffect(() => {
    violation.current = onViolation
  }, [onViolation])

  const left = (strict && !fullscreen) || !visible || !focused
  const locked = strict && left
  const active = !strict || entered

  useEffect(() => {
    if (!enabled) return
    const sync = () => {
      setFullscreen(isFullscreen())
      setVisible(document.visibilityState === "visible")
    }
    const focus = () => setFocused(true)
    const blur = () => setFocused(false)
    const block = (event: Event) => event.preventDefault()
    const keydown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && BLOCKED_KEYS.has(event.key.toLowerCase())) event.preventDefault()
      if (event.key === "F12" || event.key === "PrintScreen") event.preventDefault()
    }
    const keyup = (event: KeyboardEvent) => {
      if (event.key !== "PrintScreen") return
      navigator.clipboard?.writeText("").catch(() => undefined)
      violation.current()
    }
    document.addEventListener("fullscreenchange", sync)
    document.addEventListener("visibilitychange", sync)
    window.addEventListener("focus", focus)
    window.addEventListener("blur", blur)
    for (const name of ["copy", "cut", "paste", "contextmenu", "dragstart", "drop"]) document.addEventListener(name, block)
    document.addEventListener("keydown", keydown)
    document.addEventListener("keyup", keyup)
    return () => {
      document.removeEventListener("fullscreenchange", sync)
      document.removeEventListener("visibilitychange", sync)
      window.removeEventListener("focus", focus)
      window.removeEventListener("blur", blur)
      for (const name of ["copy", "cut", "paste", "contextmenu", "dragstart", "drop"])
        document.removeEventListener(name, block)
      document.removeEventListener("keydown", keydown)
      document.removeEventListener("keyup", keyup)
    }
  }, [enabled])

  const wasLeft = useRef(left)
  useEffect(() => {
    if (enabled && active && left && !wasLeft.current && !finishing.current) violation.current()
    wasLeft.current = left
  }, [enabled, active, left])

  const enter = useCallback(async () => {
    await document.documentElement.requestFullscreen()
    window.focus()
    setFocused(document.hasFocus())
    setEntered(true)
  }, [])

  const finish = useCallback(async () => {
    finishing.current = true
    await leaveFullscreen()
  }, [])

  return { locked, entered, enter, finish, supported: !strict || document.fullscreenEnabled }
}
