// Spotting a job that's already there, so adding it again can be checked with the person first.
// It only ever warns: nothing here stops a job being added.
import type { State, Task } from './types'

/** Words that don't change what the job is: "Buy the milk" and "Get some milk" are both "milk". */
const FILLER = new Set(['a', 'an', 'the', 'some', 'more', 'my', 'our', 'to', 'and', 'buy', 'get', 'pick', 'up'])

function words(text: string): string[] {
  const all = text.toLowerCase().replace(/['’]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean)
    .map(w => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w)) // plurals
  const kept = all.filter(w => !FILLER.has(w))
  return [...new Set(kept.length ? kept : all)]
}

/** One letter added, dropped, changed or swapped. Only for longer words, so "shed" and "bed" stay different. */
function typo(a: string, b: string) {
  if (Math.min(a.length, b.length) < 5 || /\d/.test(a + b)) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  const x = a.slice(i), y = b.slice(i)
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1)
    || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2))
}

/** Are these two jobs the same, or very nearly? */
export function similarJobs(a: string, b: string): boolean {
  const x = words(a), y = words(b)
  if (!x.length || !y.length) return false
  if (x.join('') === y.join('')) return true // also "dish washer" / "dishwasher"
  const onlyX = x.filter(w => !y.includes(w)), onlyY = y.filter(w => !x.includes(w))
  // Same words bar one spelling slip.
  if (onlyX.length === onlyY.length && onlyX.length <= 1) return !onlyX.length || typo(onlyX[0], onlyY[0])
  // One is the other with a bit more on the end: "Book car MOT" / "Book car MOT Friday".
  const shared = x.length - onlyX.length
  if (!onlyX.length || !onlyY.length) return shared >= 2 && shared / Math.max(x.length, y.length) >= 0.6
  // Long jobs that mostly agree. A different number ("room 1" / "room 2") means a different job.
  if ([...onlyX, ...onlyY].some(w => /\d/.test(w))) return false
  return shared / (shared + onlyX.length + onlyY.length) >= 0.75
}

/** Open jobs like this one, on any list this person can see. */
export function findSimilar(s: State, text: string): Task[] {
  return Object.values(s.tasks).filter(t => {
    const l = s.lists[t.list_id]
    return !t.done && l && !l.archived_at && !s.hidden.includes(l.id) && !s.pendingDeletes[l.id] && !s.pendingTaskDeletes[t.id]
      && similarJobs(text, t.text)
  })
}
