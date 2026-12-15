// How the big "add task" button looks. Each person picks this for themselves in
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
