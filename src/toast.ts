// A short message at the bottom of the screen, with an Undo button when there's something to undo,
// plus how long Undo stays available. Each person sets that in the "You" sheet; it's kept on this device.

export const UNDO_CHOICES = [0, 5, 10, 30, 60] as const
const KEY = 'pb.undoSeconds'
const DEFAULT = 10

export function undoSeconds(): number {
  const n = Number(localStorage.getItem(KEY))
  return localStorage.getItem(KEY) !== null && (UNDO_CHOICES as readonly number[]).includes(n) ? n : DEFAULT
}

export interface Toast { id: number; text: string; undo?: () => void; until: number }

let current: Toast | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let seq = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(fn => fn())

export const toast = {
  get: () => current,
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } },
  /** Show a message. With `undo`, the Undo button stays for this person's undo time. */
  show(text: string, undo?: () => void) {
    clearTimeout(timer)
    const ms = (undo ? Math.max(undoSeconds(), 4) : 4) * 1000
    current = { id: ++seq, text, undo: undo && undoSeconds() > 0 ? undo : undefined, until: Date.now() + ms }
    timer = setTimeout(() => { current = null; emit() }, ms)
    emit()
  },
  dismiss() { clearTimeout(timer); current = null; emit() },
  setUndoSeconds(n: number) {
    try { localStorage.setItem(KEY, String(n)) } catch { /* private mode */ }
    emit()
  },
}
