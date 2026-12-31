// Repeating jobs. Each one is a single row in the tasks table that never gets ticked off for good: ticking it
// moves its due date on to the next time. Until that day it "waits": it shows only on the Repeating jobs list,
// and on its own list (usually the main list) once it's due.
import type { RepeatUnit, Task } from './types'

export function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const dayOf = (date: string) => Number(date.slice(8, 10))

export const isRepeat = (t: Task) => !!t.repeat_unit
/** A repeating job that isn't due yet. */
export const isWaiting = (t: Task, today = localDate()) => isRepeat(t) && (t.done || (!!t.due && t.due > today))

/** `date` plus n units. Months and years land on `day` of the month, or its last day if it's too short. */
function plus(date: string, n: number, unit: RepeatUnit, day: number): string {
  const [y, m, d] = date.split('-').map(Number)
  if (unit === 'day' || unit === 'week') return localDate(new Date(y, m - 1, d + n * (unit === 'week' ? 7 : 1)))
  const month = m - 1 + n * (unit === 'year' ? 12 : 1)
  const last = new Date(y, month + 1, 0).getDate()
  return localDate(new Date(y, month, Math.min(day, last)))
}

/**
 * When a repeating job comes back if it's ticked on `today`. Always after today, so ticking it always clears it.
 * Counting from the due date keeps its rhythm (every Monday stays Monday) and skips any turns already missed.
 */
export function nextDue(t: Task, today = localDate()): string {
  const every = Math.max(1, t.repeat_every ?? 1), unit = t.repeat_unit ?? 'day'
  if (t.repeat_from === 'done' || !t.due) return plus(today, every, unit, dayOf(today))
  // repeat_day remembers "the 31st" through shorter months.
  const day = t.repeat_day ?? dayOf(t.due)
  for (let i = 1; ; i++) {
    const next = plus(t.due, every * i, unit, day)
    if (next > today) return next
  }
}

/** The change that sends a job off until its next date. */
export function comeBack(t: Task, today = localDate()) {
  const due = nextDue(t, today)
  // Counting from the tick, the day of the month moves with it.
  return { due, done: false, ...(t.repeat_from === 'done' ? { repeat_day: dayOf(due) } : {}) }
}

/** "Every week on Monday", "Every 3 months on the 27th", "Every year on 1 February". */
export function repeatLabel(t: Task): string {
  const n = t.repeat_every ?? 1, unit = t.repeat_unit ?? 'day'
  const base = n === 1 ? `Every ${unit}` : `Every ${n} ${unit}s`
  if (t.repeat_from === 'done') return `${base} after it's done`
  if (!t.due) return base
  const [y, m] = t.due.split('-').map(Number)
  const day = t.repeat_day ?? dayOf(t.due)
  if (unit === 'week') return `${base} on ${new Date(t.due + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'long' })}`
  if (unit === 'month') return `${base} on the ${day}${ordinal(day)}`
  // A leap year, so 29 February can be shown.
  if (unit === 'year') return `${base} on ${new Date(y - (y % 4), m - 1, day).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}`
  return base
}
const ordinal = (n: number) => (n > 10 && n < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')

/** A date in words: "Mon 4 Jan", with the year if it isn't this one. */
export function dateLabel(date: string): string {
  const d = new Date(date + 'T00:00:00')
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) })
}
