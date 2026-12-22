import type { MyDayEntry, State, Task } from './types'

export const TOP = 3
const CLEARS_AT = 1 // o'clock, in this device's time

/** Which My Day it is now, as yyyy-mm-dd. A day runs from 1am to 1am, so 00:30 still counts as the day before. */
export function myDayDate(d = new Date()): string {
  const x = new Date(d)
  if (x.getHours() < CLEARS_AT) x.setDate(x.getDate() - 1)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}

/** Does My Day carry on unchanged past 1am? From the profile once notes-my-day.sql has run, else from this device. */
export function rollover(s: State): boolean {
  const me = s.userId ? s.profiles[s.userId] : undefined
  return me && 'my_day_rollover' in me ? !!me.my_day_rollover : s.localRollover
}

/** Entries still in My Day: today's, or all of them when rolling over. */
export function currentEntries(s: State): MyDayEntry[] {
  if (rollover(s)) return s.myDay
  const today = myDayDate()
  return s.myDay.filter(e => e.day >= today)
}

export const inMyDay = (s: State, taskId: string) => currentEntries(s).some(e => e.task_id === taskId)

/** The note on a job: from the job itself, or this device if it hasn't reached the database yet. */
export const noteOf = (s: State, t: Task) => s.localNotes[t.id] ?? t.notes ?? ''
