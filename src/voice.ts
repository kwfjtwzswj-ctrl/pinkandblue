// Voice add: turn what someone said into a job and the list it goes on.
// "Buy milk on the shopping list" -> { text: "Buy milk", list: <Shopping> }
// Anything without a list name that matches one of their lists goes to "New jobs".

export const NEW_JOBS = 'New jobs'

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim()
/** "the shopping list" -> "shopping" */
const bare = (s: string) => norm(s).replace(/^(the|my|our)\s+/, '').replace(/\s+list$/, '')

/**
 * Split a spoken job into its text and, if the end names one of `lists`, that list.
 * Matches "... on/to/in/for (the|my|our) <list name> (list)" at the end, longest list name first.
 */
export function parseSpoken<L extends { name: string }>(spoken: string, lists: L[]): { text: string; list: L | null } {
  const said = spoken.trim().replace(/[.!?]+$/, '').replace(/[,\s]+please$/i, '')
  const byLength = [...lists].sort((a, b) => b.name.length - a.name.length)
  // Try each "on/to/in" from the right, so "put the box in the loft on Sean's list" picks "Sean's".
  const words = said.split(/\s+/)
  for (let i = words.length - 2; i >= 1; i--) {
    if (!/^(on|onto|to|in|into|for)$/i.test(words[i])) continue
    const tail = bare(words.slice(i + 1).join(' '))
    const hit = tail ? byLength.find(l => bare(l.name) === tail) : undefined
    if (hit) return { text: tidy(words.slice(0, i).join(' ')), list: hit }
  }
  return { text: tidy(said), list: null }
}

/** Capital first letter, no trailing "please". */
function tidy(s: string) {
  const t = s.replace(/[,\s]+please$/i, '').trim()
  return t.charAt(0).toUpperCase() + t.slice(1)
}

// ---------- speech recognition (Chrome, Android, and Safari on iPhone/iPad) ----------
interface Recognition {
  lang: string; interimResults: boolean; continuous: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void; stop(): void; abort(): void
}
type RecognitionCtor = new () => Recognition
const Ctor = (globalThis as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor })
export const canListen = typeof window !== 'undefined' && !!(Ctor.SpeechRecognition ?? Ctor.webkitSpeechRecognition)

let active: Recognition | null = null

/**
 * Listen once. Calls onText with the words so far, then onDone exactly once with the final words
 * ('' if nothing was heard). Safari on iPhone often never sends "end", or stalls on a second go,
 * so this finishes on the first final result, throws away any earlier recogniser, and has timers
 * so it can't get stuck "listening".
 */
export function listen(onText: (s: string) => void, onDone: (s: string, error?: string) => void): () => void {
  const R = Ctor.SpeechRecognition ?? Ctor.webkitSpeechRecognition
  if (!R) { onDone('', 'not-supported'); return () => {} }
  if (active) { active.onresult = active.onerror = active.onend = null; try { active.abort() } catch { /* already gone */ } }
  const r = new R()
  active = r
  r.lang = navigator.language || 'en-GB'
  r.interimResults = true
  r.continuous = false
  let text = '', error: string | undefined, finished = false
  let quiet: ReturnType<typeof setTimeout> | undefined, cap: ReturnType<typeof setTimeout> | undefined
  const finish = () => {
    if (finished) return
    finished = true
    clearTimeout(quiet); clearTimeout(cap)
    r.onresult = r.onerror = r.onend = null
    try { r.abort() } catch { /* already stopped */ }
    if (active === r) active = null
    const said = text.trim()
    onDone(said, said ? undefined : error)
  }
  // Nothing heard for a while, or a pause after some words: stop and use what we have.
  const wait = (ms: number) => { clearTimeout(quiet); quiet = setTimeout(finish, ms) }
  r.onresult = e => {
    text = Array.from(e.results, res => res[0]?.transcript ?? '').join('')
    onText(text)
    if (Array.from(e.results).every(res => res.isFinal)) finish()
    else wait(2000)
  }
  r.onerror = e => { error = e.error; finish() }
  r.onend = finish
  wait(8000)
  cap = setTimeout(finish, 20000)
  try { r.start() } catch (e) { error = (e as Error).name || 'start-failed'; finish() }
  return () => { try { r.stop() } catch { /* already stopped */ } setTimeout(finish, 1200) }
}
