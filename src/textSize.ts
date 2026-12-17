// How big the text is. Each person picks this for themselves in the "You"
// sheet; it's kept on this device only. Every font size in index.css is
// multiplied by --text-scale, so only the text grows, not the layout.

export type TextSize = 'normal' | 'larger' | 'largest'

export const TEXT_SIZES: [TextSize, string, number][] = [
  ['normal', 'Normal', 1],
  ['larger', 'Larger', 1.1],
  ['largest', 'Largest', 1.2],
]

const KEY = 'pb.textSize'
const listeners = new Set<() => void>()

function read(): TextSize {
  try {
    const saved = localStorage.getItem(KEY)
    return TEXT_SIZES.some(([v]) => v === saved) ? saved as TextSize : 'normal'
  } catch { return 'normal' }
}

function apply(size: TextSize) {
  const scale = TEXT_SIZES.find(([v]) => v === size)?.[2] ?? 1
  document.documentElement.style.setProperty('--text-scale', String(scale))
}

let current = read()

export const textSize = {
  get: () => current,
  apply: () => apply(current),
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } },
  set(size: TextSize) {
    current = size
    try { localStorage.setItem(KEY, size) } catch { /* private mode: keep for this visit */ }
    apply(size)
    listeners.forEach(fn => fn())
  },
}
