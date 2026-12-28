// How the big "add a job" button looks. Each person picks this for themselves in
// the "You" sheet; it's kept on this device only.

export type AddShape = 'round' | 'pill'
export type AddSize = 'big' | 'huge'
export type AddColour = 'auto' | 'mine' | 'black'
export type AddLook = { shape: AddShape; size: AddSize; colour: AddColour }

const KEY = 'pb.addButton'
const DEFAULT: AddLook = { shape: 'round', size: 'big', colour: 'auto' }
const listeners = new Set<() => void>()

function read(): AddLook {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    return saved && typeof saved === 'object' ? { ...DEFAULT, ...saved } : DEFAULT
  } catch { return DEFAULT }
}

let current = read()

export const addLook = {
  get: () => current,
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } },
  set(patch: Partial<AddLook>) {
    current = { ...current, ...patch }
    try { localStorage.setItem(KEY, JSON.stringify(current)) } catch { /* private mode: keep for this visit */ }
    listeners.forEach(fn => fn())
  },
}

/**
 * Where someone has dragged the button to: 0 to 1 across and down the free space on screen, so it's
 * still in view after turning the device. Null means its usual bottom right corner. This device only.
 */
export type AddSpot = { x: number; y: number }

const SPOT_KEY = 'pb.addButtonSpot'
const EDGE = 8 // px kept clear around the edge of the screen

function readSpot(): AddSpot | null {
  try {
    const p = JSON.parse(localStorage.getItem(SPOT_KEY) ?? 'null')
    const ok = (n: unknown) => typeof n === 'number' && n >= 0 && n <= 1
    return p && ok(p.x) && ok(p.y) ? { x: p.x, y: p.y } : null
  } catch { return null }
}

let spot = readSpot()

export const addSpot = {
  get: () => spot,
  subscribe: addLook.subscribe,
  set(next: AddSpot | null) {
    spot = next
    try {
      if (next) localStorage.setItem(SPOT_KEY, JSON.stringify(next))
      else localStorage.removeItem(SPOT_KEY)
    } catch { /* private mode: keep for this visit */ }
    listeners.forEach(fn => fn())
  },
}

/** The spot for a button whose top left corner is dragged to these pixels, kept on screen and clear of the Netlify badge. */
export function spotAt(left: number, top: number, button: HTMLElement): AddSpot {
  const badge = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--badge-clearance')) || 0
  const w = innerWidth - button.offsetWidth, h = innerHeight - button.offsetHeight
  const at = (v: number, free: number, end = 0) => Math.max(EDGE, Math.min(v, free - EDGE - end)) / Math.max(free, 1)
  const clamp = (n: number) => Math.max(0, Math.min(1, n))
  return { x: clamp(at(left, w)), y: clamp(at(top, h, badge)) }
}
