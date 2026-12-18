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

/** Listen once. Calls onText with the words so far, then onDone with the final words ('' if nothing was heard). */
export function listen(onText: (s: string) => void, onDone: (s: string, error?: string) => void): () => void {
  const R = Ctor.SpeechRecognition ?? Ctor.webkitSpeechRecognition
  if (!R) { onDone('', 'not-supported'); return () => {} }
  const r = new R()
  r.lang = navigator.language || 'en-GB'
  r.interimResults = true
  r.continuous = false
  let text = '', error: string | undefined, ended = false
  r.onresult = e => {
    text = Array.from(e.results, res => res[0]?.transcript ?? '').join('')
    onText(text)
  }
  r.onerror = e => { error = e.error }
  r.onend = () => { if (!ended) { ended = true; onDone(text.trim(), text.trim() ? undefined : error) } }
  try { r.start() } catch (e) { ended = true; onDone('', (e as Error).name || 'start-failed') }
  return () => { try { r.stop() } catch { /* already stopped */ } }
}
