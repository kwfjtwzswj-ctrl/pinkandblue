// The order lists appear in when you move a job. Each person picks this in Settings; it's kept on this device only.

export type MoveOrder = 'recent' | 'az'

export const MOVE_ORDERS: [MoveOrder, string][] = [['recent', 'Last updated'], ['az', 'A to Z']]

const KEY = 'pb.moveOrder'
const listeners = new Set<() => void>()

function read(): MoveOrder {
  try { return localStorage.getItem(KEY) === 'az' ? 'az' : 'recent' } catch { return 'recent' }
}

let current = read()

export const moveOrder = {
  get: () => current,
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } },
  set(order: MoveOrder) {
    current = order
    try { localStorage.setItem(KEY, order) } catch { /* private mode: keep for this visit */ }
    listeners.forEach(fn => fn())
  },
}
