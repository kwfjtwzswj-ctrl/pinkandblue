import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { DEMO, PASSKEYS, RECOVERY, deviceName, lastUpdated, listPrefs, store, taskOrder } from './store'
import { addLook, addSpot, spotAt, type AddLook, type AddSpot } from './addButton'
import type { Colour, List, Profile, RepeatFields, RepeatFrom, RepeatUnit, Task, Who } from './types'
import { dateLabel, isRepeat, isWaiting, localDate, repeatLabel } from './repeat'
import { UNDO_CHOICES, toast, undoSeconds } from './toast'
import { MOVE_ORDERS, moveOrder } from './moveOrder'
import { TEXT_SIZES, textSize } from './textSize'
import { NEW_JOBS, canListen, listen, parseSpoken } from './voice'
import { TOP, currentEntries, inMyDay, noteOf, rollover } from './myDay'
import { PRESETS, applyTheme, contrast, defaultTheme, loadCustomTheme, loadTheme, sameTheme, saveCustomTheme, saveTheme, type Theme } from './theme'

type S = ReturnType<typeof store.get> & {
  /** Repeating jobs that aren't due yet. They're kept out of `tasks`, so only the Repeating jobs list shows them. */
  waiting: Task[]
}
// Lists and jobs deleted but still inside their undo time are left out everywhere, as if already gone.
let lastState: ReturnType<typeof store.get> | null = null, lastView: S | null = null
function view(): S {
  const s = store.get()
  if (s === lastState) return lastView!
  const gone = new Set(Object.keys(s.pendingDeletes ?? {})), goneTasks = new Set(Object.keys(s.pendingTaskDeletes ?? {}))
  lastState = s
  const tasks = Object.entries(s.tasks).filter(([id, t]) => !gone.has(t.list_id) && !goneTasks.has(id))
  const today = localDate()
  lastView = {
    ...s,
    lists: Object.fromEntries(Object.entries(s.lists).filter(([id]) => !gone.has(id))),
    tasks: Object.fromEntries(tasks.filter(([, t]) => !isWaiting(t, today))),
    waiting: tasks.map(([, t]) => t).filter(t => isWaiting(t, today)),
  }
  return lastView
}
const useStore = () => useSyncExternalStore(store.subscribe, view)
const useAddLook = () => useSyncExternalStore(addLook.subscribe, addLook.get)

// ---------- small helpers ----------
const Icon = ({ d, size = 20, width = 2.2 }: { d: string; size?: number; width?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
)
const I = {
  plus: 'M12 5v14M5 12h14', back: 'M15 6l-6 6 6 6', next: 'M9 6l6 6-6 6', close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5', more: 'M5 12h.01M12 12h.01M19 12h.01',
  select: 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  bin: 'M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3',
  archive: 'M3 4h18v4H3zM5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4',
  hide: 'M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 9 6 9 6a16 16 0 0 1-2.6 3.2M6.6 6.6C4.3 8.1 3 12 3 12s4 6 9 6a8.8 8.8 0 0 0 4.4-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2',
  show: 'M3 12s4-6 9-6 9 6 9 6-4 6-9 6-9-6-9-6zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
  unlock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 7.5-2',
  star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6',
  cog: 'M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.3a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4a2 2 0 0 0 .7 2.7l.2.1a2 2 0 0 1 1 1.7v.5a2 2 0 0 1-1 1.7l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.3a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.3a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.7v-.5a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.3a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  repeat: 'M4 11V9a3 3 0 0 1 3-3h12M16 3l3 3-3 3M20 13v2a3 3 0 0 1-3 3H5M8 21l-3-3 3-3',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  note: 'M5 4h14v11l-5 5H5zM14 20v-5h5M8.5 9h7M8.5 12.5h4',
  pencil: 'M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19z',
  move: 'M4 12h15M13 6l6 6-6 6',
  flag: 'M6 21V4M6 5h11l-2.5 4L17 13H6',
  key: 'M15 7a3 3 0 1 1 0 .01M13 10l-9 9v2h3l1-1v-2h2v-2h2l1.5-1.5',
}
const Star = ({ on, size = 20 }: { on: boolean; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2}
    strokeLinejoin="round" aria-hidden="true"><path d={I.star} /></svg>
)

// ---------- which lists show where ----------
const isArchived = (l: List) => !!l.archived_at
const isHidden = (s: S, id: string) => s.hidden.includes(id)
/** Lists that appear on the main Lists screen and in the job views for this person. */
const isActive = (s: S, l: List | undefined) => !!l && !isArchived(l) && !isHidden(s, l.id)
/** Nobody can change a locked or archived list's jobs. */
const isReadOnly = (l: List | undefined) => !!l && (!!l.locked || isArchived(l))
/** Lists in this person's own order; lists they haven't placed yet go at the bottom, oldest first. */
function inOrder(s: S, lists: List[]): List[] {
  const pos = new Map(listPrefs(s).order.map((id, i) => [id, i]))
  return [...lists].sort((a, b) => (pos.get(a.id) ?? Infinity) - (pos.get(b.id) ?? Infinity) || a.created_at.localeCompare(b.created_at))
}
/** This person's main list, if it's still one they can see on their Lists screen. */
function mainList(s: S): List | null {
  const id = listPrefs(s).main
  const l = id ? s.lists[id] : undefined
  return isActive(s, l) ? l! : null
}
const ownerName = (s: S, l: List) => (l.owner === s.userId ? 'you' : s.profiles[l.owner]?.name ?? 'its creator')

function useHash() {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const f = () => setHash(location.hash)
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  return hash
}
const go = (h: string) => { location.hash = h }

/** Open and due before today. */
const isOverdue = (t: Task) => !t.done && !!t.due && t.due < localDate()
/** late: due today or earlier (pink label). overdue: due before today (row pulses red). */
function dueInfo(due: string | null): { label: string; late: boolean; overdue: boolean } | null {
  if (!due) return null
  const today = new Date(localDate() + 'T00:00:00')
  const d = new Date(due + 'T00:00:00')
  const days = Math.round((d.getTime() - today.getTime()) / 86400000)
  if (days < -1) return { label: d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), late: true, overdue: true }
  if (days === -1) return { label: 'Yesterday', late: true, overdue: true }
  if (days === 0) return { label: 'Today', late: true, overdue: false }
  if (days === 1) return { label: 'Tomorrow', late: false, overdue: false }
  if (days < 7) return { label: d.toLocaleDateString(undefined, { weekday: 'short' }), late: false, overdue: false }
  return { label: d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), late: false, overdue: false }
}
const whoName = (w: Who) => (w === 'pink' ? 'Pink job' : w === 'blue' ? 'Blue job' : 'Anyone')
const NEXT: Record<string, Who> = { none: 'pink', pink: 'blue', blue: null }

function Avatar({ p, size = 30 }: { p: Profile | undefined; size?: number }) {
  return (
    <span className={`avatar ${p?.colour ?? ''}`} style={{ width: size, height: size, fontSize: size * 0.4 }} title={p?.name}>
      {(p?.name ?? '?').slice(0, 1).toUpperCase()}
    </span>
  )
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" aria-label="Close" onClick={onClose}><Icon d={I.close} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

function Wordmark() {
  return <div className="wordmark"><span className="pink-t">PINK</span><span>&amp;</span><span className="blue-t">BLUE</span></div>
}

// ---------- sign in ----------
type AuthMode = 'start' | 'code' | 'password' | 'reset' | 'up'
const IN_HOME_SCREEN_APP = typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true)
const IS_APPLE = typeof navigator !== 'undefined' && (/iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1))
const titles: Record<AuthMode, string> = { start: 'Sign in', code: 'Check your email', password: 'Sign in with password', reset: 'Reset password', up: 'Create account' }

function AuthScreen() {
  const [mode, setMode] = useState<AuthMode>('start')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [creating, setCreating] = useState(false)
  const [haveCode, setHaveCode] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const to = (m: AuthMode) => { setMode(m); setMsg(null) }
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setMsg(null)
    try { await fn() } catch (err) { setMsg((err as Error).message) }
    setBusy(false)
  }
  const passkey = () => run(async () => { await store.signInWithPasskey() })
  const sendEmail = (e: FormEvent, create: boolean) => {
    e.preventDefault()
    run(async () => { await store.sendSignInEmail(email, create); setCreating(create); setCode(''); setHaveCode(false); setMode('code') })
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    run(async () => {
      if (mode === 'code') await store.verifyEmailCode(email, code)
      else if (mode === 'reset') { await store.sendPasswordReset(email); setMsg(`If ${email} has an account, a reset link is on its way. Open it on this device to choose a new password.`) }
      else if (mode === 'password') await store.signIn(email, password)
    })
  }
  const emailField = <label className="field">Email<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
  const status = msg && <p className="note" role="status">{msg}</p>
  return (
    <main className="screen center">
      <Wordmark />
      <h1>{titles[mode]}</h1>
      {mode === 'start' && (
        <div className="stack">
          {PASSKEYS && <>
            <button type="button" className="primary passkey-btn" disabled={busy} onClick={passkey}>
              <Icon d={I.key} size={20} />{busy ? 'One moment…' : 'Sign in with a passkey'}
            </button>
            <p className="note">Use Face ID, Touch ID or your fingerprint. On a PC, pick "phone or tablet" and scan the QR code with your phone.</p>
            {status}
            <p className="or"><span>or</span></p>
          </>}
          <form className="stack" onSubmit={e => sendEmail(e, false)}>
            {emailField}
            <button className={PASSKEYS ? 'secondary' : 'primary'} disabled={busy}>Email me a sign-in link</button>
          </form>
          {!PASSKEYS && status}
          <button type="button" className="link-btn" onClick={() => to('password')}>Use my password instead</button>
          <button type="button" className="link-btn" onClick={() => to('up')}>New here? Create an account</button>
        </div>
      )}
      {mode === 'up' && (
        <form className="stack" onSubmit={e => sendEmail(e, true)}>
          <p className="note">No password needed. We'll email you a link, and then you can add a passkey.</p>
          {emailField}
          <button className="primary" disabled={busy}>{busy ? 'One moment…' : 'Email me a link'}</button>
          {status}
          <button type="button" className="link-btn" onClick={() => to('start')}>Back to sign in</button>
        </form>
      )}
      {mode === 'code' && (
        <form className="stack" onSubmit={submit}>
          <p className="note">We sent a sign-in link to {email}. Open the email on this device and tap the link.</p>
          {IN_HOME_SCREEN_APP && IS_APPLE && <p className="note">On iPhone and iPad the link opens in Safari. Sign in there and add a passkey when asked. Then this app can use the passkey too.</p>}
          {haveCode ? <>
            <label className="field">Code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,10}" required autoFocus value={code} onChange={e => setCode(e.target.value)} /></label>
            <button className="primary" disabled={busy}>{busy ? 'One moment…' : 'Sign in'}</button>
          </> : <button type="button" className="link-btn" onClick={() => setHaveCode(true)}>Got a code instead?</button>}
          {status}
          <button type="button" className="link-btn" disabled={busy} onClick={e => sendEmail(e, creating)}>Send another email</button>
          <button type="button" className="link-btn" onClick={() => to('start')}>Back</button>
        </form>
      )}
      {(mode === 'password' || mode === 'reset') && (
        <form className="stack" onSubmit={submit}>
          {mode === 'reset' && <p className="note">Type your email and we'll send you a link to choose a new password.</p>}
          {emailField}
          {mode === 'password' && <label className="field">Password<input type="password" autoComplete="current-password" minLength={6} required value={password} onChange={e => setPassword(e.target.value)} /></label>}
          <button className="primary" disabled={busy}>{busy ? 'One moment…' : mode === 'password' ? 'Sign in' : 'Email me a reset link'}</button>
          {status}
          {mode === 'password' && <button type="button" className="link-btn" onClick={() => to('reset')}>Forgot your password?</button>}
          <button type="button" className="link-btn" onClick={() => to('start')}>Back</button>
        </form>
      )}
    </main>
  )
}

// ---------- passkeys ----------
/** Shown once after signing in with an email code, link or password: offers to add a passkey on this device. */
function PasskeyOffer() {
  useStore()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  if (!store.shouldOfferPasskey()) return null
  const add = async () => {
    setBusy(true); setMsg(null)
    try { if (await store.addPasskey()) toast.show('Passkey added. Next time, just use your face or finger.') }
    catch (err) { setMsg((err as Error).message) }
    setBusy(false)
  }
  return (
    <Sheet title="Skip the password next time" onClose={store.dismissPasskeyOffer}>
      <p className="note">Add a passkey to this {deviceName() === 'This device' ? 'device' : deviceName()} and sign in with {/iPhone|iPad|Mac/.test(deviceName()) ? 'Face ID or Touch ID' : 'your face, fingerprint or PIN'}. Nothing to remember.</p>
      {msg && <p className="note error" role="status">{msg}</p>}
      <button className="primary" disabled={busy} onClick={add}><Icon d={I.key} size={20} />{busy ? 'One moment…' : 'Add a passkey'}</button>
      <button className="link-btn" onClick={store.dismissPasskeyOffer}>Not now</button>
    </Sheet>
  )
}

/** Settings section: the passkeys on this account, add one here, remove old ones. */
function PasskeySettings() {
  const [keys, setKeys] = useState<{ id: string; friendly_name?: string; created_at: string; last_used_at?: string }[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const load = () => store.listPasskeys().then(setKeys, err => setMsg((err as Error).message))
  useEffect(() => { load() }, [])
  const add = async () => {
    setBusy(true); setMsg(null)
    try { if (await store.addPasskey()) { toast.show('Passkey added'); await load() } }
    catch (err) { setMsg((err as Error).message) }
    setBusy(false)
  }
  const remove = async (id: string, name: string) => {
    if (!window.confirm(`Remove the passkey for ${name}? You can add it again any time.`)) return
    try { await store.removePasskey(id); await load() } catch (err) { setMsg((err as Error).message) }
  }
  const when = (d?: string) => d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'never'
  return (
    <section className="stack add-look">
      <h2>Passkeys</h2>
      <p className="note">Sign in with Face ID, Touch ID or a fingerprint instead of a password. On a PC, scan the QR code with your phone. iPhone and iPad share passkeys through iCloud Keychain.</p>
      {keys && keys.length > 0 && (
        <ul className="passkey-list">
          {keys.map(k => (
            <li key={k.id}>
              <Icon d={I.key} size={18} />
              <span className="grow">{k.friendly_name || 'Passkey'}<span className="meta">Added {when(k.created_at)} · last used {when(k.last_used_at)}</span></span>
              <button className="icon-btn" aria-label={`Remove passkey for ${k.friendly_name || 'this device'}`} onClick={() => remove(k.id, k.friendly_name || 'this device')}><Icon d={I.close} size={18} /></button>
            </li>
          ))}
        </ul>
      )}
      {keys && keys.length === 0 && <p className="note">No passkeys yet.</p>}
      {PASSKEYS
        ? <button type="button" className="text-btn" disabled={busy} onClick={add}><Icon d={I.plus} size={18} />{busy ? 'One moment…' : `Add a passkey on this ${deviceName() === 'This device' ? 'device' : deviceName()}`}</button>
        : <p className="note">This browser can't make passkeys.</p>}
      {msg && <p className="note error" role="status">{msg}</p>}
    </section>
  )
}

// ---------- profile ----------
function ProfileForm({ me, onDone }: { me: Profile | null; onDone?: () => void }) {
  const [name, setName] = useState(me?.name ?? '')
  const [colour, setColour] = useState<Colour | null>(me?.colour ?? null)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !colour) return
    store.saveProfile(name.trim(), colour); onDone?.()
  }
  return (
    <form className="stack" onSubmit={submit}>
      <label className="field">Your name<input required maxLength={40} value={name} onChange={e => setName(e.target.value)} /></label>
      <fieldset className="colour-pick">
        <legend>Your colour</legend>
        {(['pink', 'blue'] as Colour[]).map(c => (
          <button type="button" key={c} className={`colour-opt ${c} ${colour === c ? 'on' : ''}`} aria-pressed={colour === c} onClick={() => setColour(c)}>
            <span className="dot" />{c === 'pink' ? 'Pink' : 'Blue'}
          </button>
        ))}
      </fieldset>
      <button className="primary" disabled={!name.trim() || !colour}>Save</button>
    </form>
  )
}

// ---------- password ----------
/** Choose a new password. From Settings it asks for the current one first; from a reset link it doesn't. */
function PasswordForm({ needCurrent, onDone }: { needCurrent: boolean; onDone: () => void }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const mismatch = again.length > 0 && next !== again
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (next !== again) return
    setBusy(true); setMsg(null)
    try { await store.changePassword(next, needCurrent ? current : undefined); toast.show('Password changed'); onDone() }
    catch (err) { setMsg((err as Error).message) }
    setBusy(false)
  }
  return (
    <form className="stack" onSubmit={submit}>
      {needCurrent && <label className="field">Current password<input type="password" autoComplete="current-password" required value={current} onChange={e => setCurrent(e.target.value)} /></label>}
      <label className="field">New password<input type="password" autoComplete="new-password" minLength={6} required value={next} onChange={e => setNext(e.target.value)} /></label>
      <label className="field">New password again<input type="password" autoComplete="new-password" minLength={6} required value={again} onChange={e => setAgain(e.target.value)} /></label>
      {mismatch && <p className="note error" role="status">The two new passwords don't match.</p>}
      {msg && <p className="note error" role="status">{msg}</p>}
      <button className="primary" disabled={busy || mismatch}>{busy ? 'One moment…' : 'Save new password'}</button>
    </form>
  )
}

/** Shown after opening a "reset your password" email link: that link has signed you in, now pick a new password. */
function RecoveryScreen({ onDone }: { onDone: () => void }) {
  return (
    <main className="screen center">
      <Wordmark />
      <h1>Choose a new password</h1>
      <PasswordForm needCurrent={false} onDone={onDone} />
      <button type="button" className="link-btn" onClick={onDone}>Not now</button>
    </main>
  )
}

// ---------- theme ----------
/** Background and text colour for this device. Changes apply straight away. */
function ThemePicker({ colour }: { colour: Colour | undefined }) {
  const [theme, setTheme] = useState<Theme>(() => loadTheme(colour))
  const [mine, setMine] = useState<Theme | null>(loadCustomTheme)
  const pick = (t: Theme) => { setTheme(t); saveTheme(t, colour) }
  const keep = (t: Theme | null) => { setMine(t); saveCustomTheme(t) }
  const isPreset = PRESETS.some(p => sameTheme(p.theme, theme))
  const isMine = !!mine && sameTheme(mine, theme)
  const lowContrast = contrast(theme.bg, theme.fg) < 4.5
  return (
    <fieldset className="stack">
      <legend>Theme</legend>
      <div className="themes">
        {PRESETS.map(p => {
          const on = sameTheme(p.theme, theme)
          return (
            <button type="button" key={p.name} className={`theme-opt ${on ? 'on' : ''}`} aria-pressed={on}
              style={{ background: p.theme.bg, color: p.theme.fg }} onClick={() => pick(p.theme)}>
              {p.name}<small>Aa</small>
            </button>
          )
        })}
        {mine && (
          <div className="theme-mine">
            <button type="button" className={`theme-opt ${isMine ? 'on' : ''}`} aria-pressed={isMine}
              style={{ background: mine.bg, color: mine.fg }} onClick={() => pick(mine)}>
              My theme<small>Aa</small>
            </button>
            <button type="button" className="theme-del" aria-label="Delete my theme" title="Delete my theme" onClick={() => keep(null)}>
              <Icon d={I.close} size={12} width={3} />
            </button>
          </div>
        )}
      </div>
      <div className="colour-row">
        <label className="colour-field">
          <input type="color" value={theme.bg} onChange={e => pick({ ...theme, bg: e.target.value.toUpperCase() })} />Background
        </label>
        <label className="colour-field">
          <input type="color" value={theme.fg} onChange={e => pick({ ...theme, fg: e.target.value.toUpperCase() })} />Text
        </label>
      </div>
      {lowContrast && <p className="note error" role="status">These two colours are hard to read together. Try a lighter or darker text colour.</p>}
      {!isPreset && !isMine && (
        <div className="row-btns">
          <button type="button" className="text-btn" onClick={() => keep(theme)}>{mine ? 'Replace my theme with these colours' : 'Save as my theme'}</button>
          <button type="button" className="text-btn muted" onClick={() => pick(defaultTheme(colour))}>Reset to {colour === 'pink' ? 'Pink' : 'Blue'}</button>
        </div>
      )}
    </fieldset>
  )
}

// The big add button on a list. `tint` is the colour it takes on that screen.
function AddButton({ look, tint, onClick, preview, label = 'Add a job' }: { look: AddLook; tint: 'pink' | 'blue' | 'ink'; onClick?: () => void; preview?: boolean; label?: string }) {
  const icon = look.size === 'huge' ? 34 : 28
  const saved = useSyncExternalStore(addSpot.subscribe, addSpot.get)
  const [drag, setDrag] = useState<AddSpot | null>(null)
  const g = useRef<{ x: number; y: number; left: number; top: number; moved: boolean; spot: AddSpot | null } | null>(null)
  const floats = !preview
  const spot = floats ? drag ?? saved : null
  const down = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return
    // Straight away, so a fast mouse can't leave the button behind.
    e.currentTarget.setPointerCapture(e.pointerId)
    const box = e.currentTarget.getBoundingClientRect()
    g.current = { x: e.clientX, y: e.clientY, left: box.left, top: box.top, moved: false, spot: null }
  }
  const move = (e: React.PointerEvent<HTMLButtonElement>) => {
    const st = g.current
    if (!st || !e.buttons) return
    const dx = e.clientX - st.x, dy = e.clientY - st.y
    if (!st.moved) {
      if (Math.hypot(dx, dy) < 8) return // still a tap
      st.moved = true
    }
    st.spot = spotAt(st.left + dx, st.top + dy, e.currentTarget)
    setDrag(st.spot)
  }
  // From the ref, as a quick flick can end before `drag` has caught up.
  const up = () => { if (g.current?.spot) addSpot.set(g.current.spot); setDrag(null) }
  const cancel = () => { g.current = null; setDrag(null) }
  // Letting go after a drag also counts as a click, which mustn't open the add box.
  const click = () => { const dragged = g.current?.moved; g.current = null; if (!dragged) onClick?.() }
  return (
    <button type="button" className={`fab ${look.shape} ${look.size} ${tint} ${preview ? 'preview' : ''} ${drag ? 'dragging' : ''}`}
      style={spot ? { left: `${spot.x * 100}vw`, top: `${spot.y * 100}dvh`, right: 'auto', bottom: 'auto', translate: `${-spot.x * 100}% ${-spot.y * 100}%` } : undefined}
      onClick={click} {...(floats ? { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: cancel, title: 'Drag to move' } : {})}
      aria-label={look.shape === 'round' ? label : undefined} tabIndex={preview ? -1 : undefined} aria-hidden={preview || undefined}>
      <Icon d={I.plus} size={icon} width={3} />{look.shape === 'pill' && <span>{label}</span>}
    </button>
  )
}

function addTint(look: AddLook, filter: Filter, mine: Colour | undefined): 'pink' | 'blue' | 'ink' {
  if (look.colour === 'black') return 'ink'
  if (look.colour === 'mine') return mine ?? 'ink'
  return filter === 'all' ? 'ink' : filter
}

function AddButtonPicker({ mine }: { mine: Colour | undefined }) {
  const moved = useSyncExternalStore(addSpot.subscribe, addSpot.get) !== null
  const look = useAddLook()
  const opts = (key: keyof AddLook, legend: string, choices: [string, string][]) => (
    <fieldset className="seg">
      <legend>{legend}</legend>
      {choices.map(([v, label]) => (
        <button type="button" key={v} className={`seg-opt all ${look[key] === v ? 'on' : ''}`} aria-pressed={look[key] === v} onClick={() => addLook.set({ [key]: v } as Partial<AddLook>)}>{label}</button>
      ))}
    </fieldset>
  )
  return (
    <section className="stack add-look">
      <h2>Add button</h2>
      <p className="note">Drag the button with your thumb or mouse to put it anywhere on the screen. It stays there on this device.</p>
      {moved && <button type="button" className="text-btn" onClick={() => addSpot.set(null)}>Put it back in the corner</button>}
      <div className="add-preview"><AddButton look={look} tint={addTint(look, 'all', mine)} preview /></div>
      {opts('shape', 'Shape', [['round', 'Round'], ['pill', 'With words']])}
      {opts('size', 'Size', [['big', 'Big'], ['huge', 'Huge']])}
      {opts('colour', 'Colour', [['auto', 'Match filter'], ['mine', 'My colour'], ['black', 'Match text']])}
    </section>
  )
}

function TextSizePicker() {
  const size = useSyncExternalStore(textSize.subscribe, textSize.get)
  return (
    <section className="stack add-look">
      <h2>Text size</h2>
      <fieldset className="seg">
        <legend className="sr-only">Text size</legend>
        {TEXT_SIZES.map(([v, label]) => (
          <button type="button" key={v} className={`seg-opt all ${size === v ? 'on' : ''}`} aria-pressed={size === v} onClick={() => textSize.set(v)}>{label}</button>
        ))}
      </fieldset>
    </section>
  )
}

function MoveOrderPicker() {
  const order = useSyncExternalStore(moveOrder.subscribe, moveOrder.get)
  return (
    <section className="stack add-look">
      <h2>Moving jobs</h2>
      <p className="note">The order your lists appear in when you move a job.</p>
      <fieldset className="seg">
        <legend className="sr-only">Order of lists when moving a job</legend>
        {MOVE_ORDERS.map(([v, label]) => (
          <button type="button" key={v} className={`seg-opt all ${order === v ? 'on' : ''}`} aria-pressed={order === v} onClick={() => moveOrder.set(v)}>{label}</button>
        ))}
      </fieldset>
    </section>
  )
}

function UndoPicker() {
  const secs = useSyncExternalStore(toast.subscribe, undoSeconds)
  return (
    <section className="stack add-look">
      <h2>Undo time</h2>
      <p className="note">How long you get to undo moving jobs, or deleting, archiving or hiding a list. A deleted list is only removed for good once this runs out.</p>
      <fieldset className="seg">
        <legend className="sr-only">Undo time</legend>
        {UNDO_CHOICES.map(n => (
          <button type="button" key={n} className={`seg-opt all ${secs === n ? 'on' : ''}`} aria-pressed={secs === n} onClick={() => toast.setUndoSeconds(n)}>
            {n === 0 ? 'Off' : n < 60 ? `${n}s` : `${n / 60} min`}
          </button>
        ))}
      </fieldset>
    </section>
  )
}

// ---------- lists ----------
function ListsScreen() {
  const s = useStore()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [joining, setJoining] = useState(false)
  const [more, setMore] = useState(false)
  const [openRow, setOpenRow] = useState<{ id: string; side: Side } | null>(null)
  const [deleting, setDeleting] = useState<List | null>(null)
  const look = useAddLook()
  const all = Object.values(s.lists).sort((a, b) => a.created_at.localeCompare(b.created_at))
  const lists = inOrder(s, all.filter(l => isActive(s, l)))
  const main = mainList(s)
  const archivedCount = all.filter(isArchived).length
  const hiddenCount = all.filter(l => !isArchived(l) && isHidden(s, l.id)).length
  const actions: RowActions = {
    archive: l => { setOpenRow(null); archive(l) },
    hide: l => { setOpenRow(null); hide(l) },
    remove: l => { setOpenRow(null); setDeleting(l) },
    notOwner: l => toast.show(`Only ${ownerName(s, l)} can delete "${l.name}"`),
  }
  const create = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    const id = store.createList(name.trim()); setName(''); setAdding(false); go(`#/list/${id}`)
  }
  return (
    <main className={`screen lists-screen fab-${look.size}`}>
      <header className="top">
        <Wordmark />
        <span className="top-right">
          <button className="icon-btn" aria-label="More: archived and hidden lists" onClick={() => setMore(true)}><Icon d={I.more} size={22} width={3} /></button>
          <a className="icon-btn" href="#/settings" aria-label="Settings" title="Settings"><Icon d={I.cog} size={24} width={2} /></a>
        </span>
      </header>
      <h1 aria-label="Job Lists"><span className="pink-t">JOB</span><span className="blue-t">LISTS</span></h1>
      <JobTiles />
      <div className="lists-head">
        <h2>My lists</h2>
        <button className="icon-btn" aria-label="Add a list" title="Add a list" onClick={() => setAdding(true)}><Icon d={I.plus} size={24} width={2.6} /></button>
        {lists.length > 0 && <a className="icon-btn" href="#/list-settings" aria-label="List settings" title="List settings"><Icon d={I.cog} size={22} width={2} /></a>}
      </div>
      {adding && (
        <form className="inline-add new-list" onSubmit={create}>
          <input autoFocus aria-label="List name" placeholder="List name" maxLength={80} value={name} onChange={e => setName(e.target.value)}
            onBlur={() => !name && setAdding(false)} onKeyDown={e => { if (e.key === 'Escape') { setName(''); setAdding(false) } }} enterKeyHint="done" />
          <button className="primary small">Create</button>
        </form>
      )}
      <ul className="lists">
        {lists.map(l => <ListRow key={l.id} l={l} isMain={l.id === main?.id} actions={actions} open={openRow?.id === l.id ? openRow.side : null}
          onOpen={side => setOpenRow(side ? { id: l.id, side } : null)} />)}
      </ul>
      {lists.length > 0 && <p className="note swipe-hint">Swipe a list right to archive it, or left to hide or delete it.</p>}
      {lists.length === 0 && !adding && <p className="note">No lists yet. Tap + to make one, or join your partner's with their invite code.</p>}
      <button className="text-btn muted" onClick={() => setJoining(true)}><Icon d={I.link} size={18} />Join with a code</button>
      {!adding && <QuickAdd lists={lists} main={main} />}
      {joining && <JoinSheet onClose={() => setJoining(false)} />}
      {more && (
        <Sheet title="More" onClose={() => setMore(false)}>
          <nav className="menu-list">
            <a href="#/archived" onClick={() => setMore(false)}>
              <Icon d={I.archive} /><span className="grow">Archived lists<span className="meta">Put away for everyone</span></span>
              <span className="count">{archivedCount}</span><Icon d={I.next} size={16} />
            </a>
            <a href="#/hidden" onClick={() => setMore(false)}>
              <Icon d={I.hide} /><span className="grow">Hidden lists<span className="meta">Hidden from your view only</span></span>
              <span className="count">{hiddenCount}</span><Icon d={I.next} size={16} />
            </a>
          </nav>
        </Sheet>
      )}
      {deleting && <DeleteSheet list={deleting} onClose={() => setDeleting(null)} />}
    </main>
  )
}

function JobTiles() {
  const s = useStore()
  const open = Object.values(s.tasks).filter(t => !t.done && isActive(s, s.lists[t.list_id]))
  const nOverdue = open.filter(isOverdue).length
  const day = myDayJobs(s), dayLeft = day.filter(j => !j.t.done).length
  return (
    <nav className="job-tiles" aria-label="Jobs across all lists">
      <a className="job-tile my-day" href="#/my-day">
        <Icon d={I.sun} size={22} width={2} />
        <span className="grow">
          <span className="job-tile-name">My Day</span>
          <span className="meta">{day.length === 0 ? 'Nothing added yet' : dayLeft === 0 ? 'All done' : `${dayLeft} to do`}</span>
        </span>
        <Icon d={I.next} size={16} />
      </a>
      {(['pink', 'blue'] as Colour[]).map(c => {
        const n = open.filter(t => t.who === c).length
        return (
          <a key={c} className={`job-tile small ${c}`} href={`#/jobs/${c}`} aria-label={`All ${c} jobs, ${n} to do`}>
            <span className="job-tile-name">All {c}</span>
            <span className="meta"><span className="dot" />{n === 0 ? 'None' : `${n} to do`}</span>
          </a>
        )
      })}
      <a className="job-tile small overdue" href="#/jobs/all/overdue" aria-label={`Overdue jobs, ${nOverdue} to do`}>
        <span className="job-tile-name">Overdue</span>
        <span className="meta"><span className="dot" />{nOverdue === 0 ? 'None' : `${nOverdue} to do`}</span>
      </a>
      {store.repeatsReady() && (
        <a className="job-tile repeats" href="#/repeating">
          <Icon d={I.repeat} size={18} width={2} /><span className="grow job-tile-name">Repeating jobs</span><Icon d={I.next} size={16} />
        </a>
      )}
    </nav>
  )
}

const MainTag = () => <span className="main-tag" title="Your main list"><Star on size={12} />Main</span>

// ---------- order and main list ----------
/** Drag the handles to put lists in your own order, and tap a star to make that list your main list. */
function ArrangeLists({ lists, mainId }: { lists: List[]; mainId: string | null }) {
  return (
    <>
      <p className="note">Drag <Icon d={I.grip} size={14} width={3.2} /> or use the arrows to put your lists in order.</p>
      <p className="note">Tap a <Star on={false} size={14} /> to make that list your main list. Jobs you add with the big add button on the Job Lists screen go into your main list.</p>
      <p className="note">Only you see your order and your main list.</p>
      <Arrange className="lists" items={lists.map(l => ({ id: l.id, name: l.name }))} onSave={ids => store.setListOrder(ids)}
        render={(id, name) => {
          const isMain = id === mainId
          return {
            label: <span className="grow list-name">{name}{isMain && <MainTag />}</span>,
            after: (
              <button className={`icon-btn star-btn ${isMain ? 'on' : ''}`} aria-pressed={isMain}
                aria-label={isMain ? `${name} is your main list. Tap to unset` : `Make ${name} your main list`}
                onClick={() => store.setMainList(isMain ? null : id)}>
                <Star on={isMain} size={22} />
              </button>
            ),
          }
        }} />
    </>
  )
}

/**
 * A list of rows you can put in order: drag the grip (finger or mouse), use the up and down
 * buttons, or the arrow keys on the grip. Calls onSave with every id, top first, after each move.
 */
function Arrange({ items, onSave, render, className = '' }: {
  items: { id: string; name: string }[]
  onSave: (ids: string[]) => void
  render: (id: string, name: string) => { label: ReactNode; after?: ReactNode }
  className?: string
}) {
  const [order, setOrder] = useState(() => items.map(x => x.id))
  const [drag, setDrag] = useState<{ id: string; dy: number } | null>(null)
  const g = useRef<{ y: number; h: number } | null>(null)
  const byId = Object.fromEntries(items.map(x => [x.id, x]))
  // Keep up with rows added or removed elsewhere while arranging.
  const ids = [...order.filter(id => byId[id]), ...items.map(x => x.id).filter(id => !order.includes(id))]
  const save = (next: string[]) => { setOrder(next); onSave(next) }
  const swap = (arr: string[], i: number, j: number) => { const n = [...arr]; [n[i], n[j]] = [n[j], n[i]]; return n }
  const nudge = (id: string, by: number) => {
    const i = ids.indexOf(id), j = i + by
    if (j >= 0 && j < ids.length) save(swap(ids, i, j))
  }
  const down = (id: string) => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    g.current = { y: e.clientY, h: e.currentTarget.closest('li')?.offsetHeight ?? 60 }
    setOrder(ids); setDrag({ id, dy: 0 })
  }
  const move = (e: React.PointerEvent) => {
    const st = g.current
    if (!st || !drag) return
    let dy = e.clientY - st.y, next = ids
    const i = ids.indexOf(drag.id)
    // Past halfway over a neighbour: swap with it, and carry on measuring from its old spot.
    if (dy > st.h / 2 && i < ids.length - 1) { next = swap(ids, i, i + 1); st.y += st.h; dy -= st.h }
    else if (dy < -st.h / 2 && i > 0) { next = swap(ids, i, i - 1); st.y -= st.h; dy += st.h }
    if (next !== ids) setOrder(next)
    setDrag({ id: drag.id, dy })
  }
  const up = () => {
    if (!drag) return
    g.current = null; setDrag(null)
    if (ids.join() !== items.map(x => x.id).join()) save(ids)
  }
  return (
    <ul className={`arrange ${className}`}>
      {ids.map((id, i) => {
        const { name } = byId[id], dragging = drag?.id === id, { label, after } = render(id, name)
        return (
          <li key={id} className={`arrange-row ${dragging ? 'dragging' : ''}`} style={dragging ? { transform: `translateY(${drag!.dy}px)` } : undefined}>
            <button className="grip" aria-label={`Move ${name}. Use the up and down arrow keys`} title="Drag to move"
              onPointerDown={down(id)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
              onKeyDown={e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); nudge(id, e.key === 'ArrowUp' ? -1 : 1) } }}>
              <Icon d={I.grip} size={22} width={3.4} />
            </button>
            {label}
            <span className="arrange-steps">
              <button className="icon-btn" aria-label={`Move ${name} up`} disabled={i === 0} onClick={() => nudge(id, -1)}><Icon d={I.up} size={18} /></button>
              <button className="icon-btn" aria-label={`Move ${name} down`} disabled={i === ids.length - 1} onClick={() => nudge(id, 1)}><Icon d={I.down} size={18} /></button>
            </span>
            {after}
          </li>
        )
      })}
    </ul>
  )
}

/** The big add button on the Lists screen: jobs go straight into this person's main list. */
function QuickAdd({ lists, main }: { lists: List[]; main: List | null }) {
  const look = useAddLook()
  const [adding, setAdding] = useState(false)
  const [picking, setPicking] = useState(false)
  const [draft, setDraft] = useState('')
  const [who, setWho] = useState<Who>(null)
  const input = useRef<HTMLInputElement>(null)
  if (lists.length === 0) return null
  const filter: Filter = who ?? 'all'
  // Focus inside the tap itself, so phones bring the keyboard up straight away.
  const start = (l: List) => {
    if (isReadOnly(l)) { toast.show(`"${l.name}" is locked, so jobs can't be added to it`); return }
    input.current?.focus(); setAdding(true)
  }
  const openAdd = () => { if (main) start(main); else setPicking(true) }
  const closeAdd = () => { setAdding(false); setDraft(''); input.current?.blur() }
  const add = (e: FormEvent) => {
    e.preventDefault()
    if (!main || !draft.trim()) return
    store.addTask(main.id, draft.trim(), who); setDraft('')
    toast.show(`Added to "${main.name}"`)
    input.current?.focus() // stay open for the next one
  }
  const cycleWho = () => setWho(w => (w === null ? 'pink' : w === 'pink' ? 'blue' : null))
  return (
    <>
      <form className={`add-bar quick-add ${filter} ${adding ? 'open' : ''}`} onSubmit={add} aria-hidden={!adding}>
        <button type="button" className="who-btn quick-who" tabIndex={adding ? 0 : -1}
          aria-label={`Job is for ${who ?? 'anyone'}. Tap to change`} title="Pink, blue or anyone"
          onPointerDown={e => e.preventDefault()} onClick={cycleWho}>
          <span className={`who ${who ?? ''}`} />
        </button>
        <input ref={input} aria-label={main ? `New job for ${main.name}` : 'New job'} tabIndex={adding ? 0 : -1}
          placeholder={main ? `Add ${who ? `a ${who} job` : 'a job'} to ${main.name}` : 'Add a job'} value={draft}
          onChange={e => setDraft(e.target.value)} onKeyDown={e => e.key === 'Escape' && closeAdd()}
          onBlur={() => !draft.trim() && setAdding(false)} enterKeyHint="done" />
        <button className="add-btn" aria-label="Save job" tabIndex={adding ? 0 : -1}><Icon d={I.check} width={2.6} /></button>
      </form>
      {!adding && <AddButton look={look} tint={addTint(look, 'all', store.me()?.colour)} onClick={openAdd} label="Add a job" />}
      {picking && (
        <Sheet title="Pick your main list" onClose={() => setPicking(false)}>
          <p className="note">Jobs you add from the Lists screen go into your main list. You can change it any time with <b>Order &amp; main list</b>.</p>
          <nav className="menu-list">
            {lists.map(l => (
              <button key={l.id} onClick={() => { store.setMainList(l.id); setPicking(false); start(l) }}>
                <Star on={false} /><span className="grow">{l.name}</span>
              </button>
            ))}
          </nav>
        </Sheet>
      )}
    </>
  )
}

// ---------- list rows: swipe on touch screens, buttons with a mouse ----------
type Side = 'left' | 'right'
interface RowActions {
  archive: (l: List) => void
  hide: (l: List) => void
  remove: (l: List) => void
  notOwner: (l: List) => void
}
const UNDER_R = 88 // width of the Archive button that a right swipe uncovers

const archive = (l: List) => { store.archiveList(l.id, true); toast.show(`Archived "${l.name}" for everyone`, () => store.archiveList(l.id, false)) }
const hide = (l: List) => { store.hideList(l.id, true); toast.show(`Hid "${l.name}" from your lists`, () => store.hideList(l.id, false)) }

function ListRow({ l, isMain, actions, open, onOpen }: { l: List; isMain: boolean; actions: RowActions; open: Side | null; onOpen: (side: Side | null) => void }) {
  const s = useStore()
  const isOwner = l.owner === s.userId
  const underL = isOwner ? 176 : 88 // a left swipe uncovers Hide, plus Delete for the creator
  const [drag, setDrag] = useState<number | null>(null)
  const g = useRef<{ x: number; y: number; base: number; axis: 'x' | 'y' | null } | null>(null)
  const moved = useRef(false)
  const front = useRef<HTMLDivElement>(null)
  const rest = open === 'right' ? UNDER_R : open === 'left' ? -underL : 0
  const offset = drag ?? rest

  const down = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') return // mouse users get the buttons instead
    g.current = { x: e.clientX, y: e.clientY, base: rest, axis: null }
    moved.current = false
  }
  const move = (e: React.PointerEvent) => {
    const st = g.current
    if (!st) return
    const dx = e.clientX - st.x, dy = e.clientY - st.y
    if (!st.axis) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { st.axis = 'x'; front.current?.setPointerCapture(e.pointerId) }
      else if (Math.abs(dy) > 10) st.axis = 'y'
      else return
    }
    if (st.axis !== 'x') return
    moved.current = true
    const w = front.current?.offsetWidth ?? 400
    setDrag(Math.max(-w, Math.min(w, st.base + dx)))
  }
  const up = () => {
    const st = g.current
    g.current = null
    if (!st || st.axis !== 'x' || drag === null) { setDrag(null); return }
    const x = drag, w = front.current?.offsetWidth ?? 400
    setDrag(null)
    if (x > w * 0.5) actions.archive(l)
    else if (x < -w * 0.5) { if (isOwner) actions.remove(l); else { actions.notOwner(l); onOpen('left') } }
    else if (x > 44) onOpen('right')
    else if (x < -44) onOpen('left')
    else onOpen(null)
  }
  const cancel = () => { g.current = null; setDrag(null) }

  const open_ = (side: Side) => open === side
  const pink = Object.values(s.tasks).filter(t => t.list_id === l.id && !t.done)
  const nPink = pink.filter(t => t.who === 'pink').length, nBlue = pink.filter(t => t.who === 'blue').length
  const members = s.members.filter(m => m.list_id === l.id)
  return (
    <li className={`swipe ${drag !== null ? 'dragging' : ''}`}>
      <div className="under under-left" aria-hidden={!open_('right')} style={{ opacity: offset > 0 ? 1 : 0 }}>
        <button className="under-btn archive" tabIndex={open_('right') ? 0 : -1} onClick={() => actions.archive(l)}
          style={{ width: Math.max(UNDER_R, offset) }}>
          <Icon d={I.archive} />Archive
        </button>
      </div>
      <div className="under under-right" aria-hidden={!open_('left')} style={{ opacity: offset < 0 ? 1 : 0 }}>
        <button className="under-btn hide" tabIndex={open_('left') ? 0 : -1} onClick={() => actions.hide(l)}><Icon d={I.hide} />Hide</button>
        {isOwner && (
          <button className="under-btn delete" tabIndex={open_('left') ? 0 : -1} onClick={() => actions.remove(l)}
            style={{ width: Math.max(88, -offset - 88) }}>
            <Icon d={I.bin} />Delete
          </button>
        )}
      </div>
      <div className="swipe-front" ref={front} style={{ transform: offset ? `translateX(${offset}px)` : undefined }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}>
        <a className="list-row" href={`#/list/${l.id}`} draggable={false}
          onClick={e => { if (moved.current || open) { e.preventDefault(); moved.current = false; onOpen(null) } }}>
          <span className="grow">
            <span className="list-name">{l.name}{l.locked && <span className="lock-tag" title="Locked"><Icon d={I.lock} size={14} /></span>}{isMain && <MainTag />}</span>
            <span className="meta">
              {pink.length} to do
              {nPink > 0 && <> · <span className="pink-t">{nPink} pink</span></>}
              {nBlue > 0 && <> · <span className="blue-t">{nBlue} blue</span></>}
            </span>
          </span>
          <span className="avatars">{members.map(m => <Avatar key={m.user_id} p={s.profiles[m.user_id]} size={26} />)}</span>
          <Icon d={I.next} size={16} />
        </a>
        <span className="row-tools">
          <button className="icon-btn" title="Archive for everyone" aria-label={`Archive ${l.name}`} onClick={() => actions.archive(l)}><Icon d={I.archive} size={18} /></button>
          <button className="icon-btn" title="Hide from my lists" aria-label={`Hide ${l.name}`} onClick={() => actions.hide(l)}><Icon d={I.hide} size={18} /></button>
          {isOwner && <button className="icon-btn bin" title="Delete list" aria-label={`Delete ${l.name}`} onClick={() => actions.remove(l)}><Icon d={I.bin} size={18} /></button>}
        </span>
      </div>
    </li>
  )
}

// ---------- settings ----------
function SettingsScreen() {
  const s = useStore()
  const me = store.me()
  const [pw, setPw] = useState(false)
  const [resetSent, setResetSent] = useState(false)
  const sendReset = async () => {
    try { await store.sendPasswordReset(s.email ?? ''); setResetSent(true) } catch (err) { toast.show((err as Error).message) }
  }
  return (
    <main className="screen settings-screen">
      <header className="top">
        <button className="back" onClick={() => go('#/')}><Icon d={I.back} size={22} />Job Lists</button>
      </header>
      <h1>Settings</h1>
      <section className="stack settings-section">
        <h2 className="with-avatar"><Avatar p={me ?? undefined} size={28} />You</h2>
        <ProfileForm me={me} onDone={() => toast.show('Saved')} />
      </section>
      <section className="stack settings-section">
        <h2>Lists</h2>
        <nav className="menu-list">
          <a href="#/list-settings">
            <Icon d={I.grip} width={3} /><span className="grow">List settings<span className="meta">Put your lists in order and pick your main list</span></span><Icon d={I.next} size={16} />
          </a>
        </nav>
      </section>
      <section className="settings-section">{/* The key starts it afresh when your colour changes, as that can change the default theme. */}<ThemePicker key={me?.colour} colour={me?.colour} /></section>
      <TextSizePicker />
      <AddButtonPicker mine={me?.colour} />
      <MoveOrderPicker />
      <UndoPicker />
      {!DEMO && <PasskeySettings />}
      {!DEMO && (
        <section className="stack add-look">
          <h2>Password</h2>
          {pw ? <PasswordForm needCurrent onDone={() => setPw(false)} /> : (
            <button type="button" className="text-btn" onClick={() => setPw(true)}><Icon d={I.key} size={18} />Change password</button>
          )}
          {resetSent ? <p className="note" role="status">A reset link is on its way to {s.email}. Open it on this device to choose a new password.</p> : (
            <button type="button" className="text-btn muted" onClick={sendReset}>Forgot it? Email me a reset link</button>
          )}
          <p className="note">For your safety nobody can see your password, not even you or us. It's stored scrambled, so if you forget it, a reset link is the way back in.</p>
        </section>
      )}
      <section className="stack add-look">
        <h2>Account</h2>
        {!DEMO && <p className="note">Signed in as {s.email}</p>}
        <button className="text-btn danger" onClick={() => store.signOut()}>{DEMO ? 'Clear demo data' : 'Sign out'}</button>
      </section>
    </main>
  )
}

function ListSettingsScreen() {
  const s = useStore()
  const all = Object.values(s.lists).sort((a, b) => a.created_at.localeCompare(b.created_at))
  const lists = inOrder(s, all.filter(l => isActive(s, l)))
  const main = mainList(s)
  return (
    <main className="screen">
      <header className="top">
        <button className="back" onClick={() => go('#/')}><Icon d={I.back} size={22} />Job Lists</button>
        <a className="text-btn muted" href="#/settings"><Icon d={I.cog} size={18} width={2} />Settings</a>
      </header>
      <h1>List settings</h1>
      {lists.length === 0 ? <p className="note">No lists yet.</p> : <ArrangeLists lists={lists} mainId={main?.id ?? null} />}
      <button className="primary arrange-done" onClick={() => go('#/')}>Done</button>
    </main>
  )
}

function Toaster() {
  const t = useSyncExternalStore(toast.subscribe, toast.get)
  if (!t) return null
  return (
    <div className="status" role="status" key={t.id}>
      {t.text}
      {t.undo && <button className="link-btn" onClick={() => { t.undo!(); toast.dismiss() }}>Undo</button>}
    </div>
  )
}

/** Confirm a permanent delete. Only the list's creator ever gets here. */
function DeleteSheet({ list, onClose }: { list: List; onClose: () => void }) {
  const s = useStore()
  const waiting = s.waiting.filter(t => t.list_id === list.id).length
  const n = Object.values(s.tasks).filter(t => t.list_id === list.id).length + waiting
  const shared = s.members.filter(m => m.list_id === list.id).length > 1
  return (
    <Sheet title={`Delete "${list.name}"?`} onClose={onClose}>
      {list.locked ? (
        <>
          <p className="note">This list is locked. Unlock it first if you really want to delete it.</p>
          <button className="primary" onClick={() => store.lockList(list.id, false)}><Icon d={I.unlock} size={18} />Unlock</button>
        </>
      ) : (
        <>
          <p className="note">
            This permanently deletes the list and its {n} {n === 1 ? 'job' : 'jobs'}{waiting > 0 ? ` (${waiting} repeating and not due yet)` : ''}{shared ? ' for everyone on it' : ''}.
            {undoSeconds() > 0 ? ` You'll have ${undoSeconds()} seconds to undo, then it's gone for good.` : " It can't be undone."}
            {' '}To keep it but put it away, archive it instead.
          </p>
          <button className="primary danger" onClick={() => {
            store.deleteList(list.id); onClose()
            toast.show(`Deleted "${list.name}"`, () => store.undoDelete(list.id))
            if (location.hash.includes(list.id)) go('#/')
          }}>
            <Icon d={I.bin} size={18} />Delete for good
          </button>
          <button className="text-btn muted" onClick={() => { archive(list); onClose() }}><Icon d={I.archive} size={18} />Archive instead</button>
        </>
      )}
    </Sheet>
  )
}

// ---------- archived and hidden lists ----------
function ShelfScreen({ kind }: { kind: 'archived' | 'hidden' }) {
  const s = useStore()
  const [deleting, setDeleting] = useState<List | null>(null)
  const lists = Object.values(s.lists)
    .filter(l => (kind === 'archived' ? isArchived(l) : !isArchived(l) && isHidden(s, l.id)))
    .sort((a, b) => (b.archived_at ?? b.created_at).localeCompare(a.archived_at ?? a.created_at))
  return (
    <main className="screen">
      <header className="top">
        <button className="back" onClick={() => go('#/')}><Icon d={I.back} size={22} />Job Lists</button>
      </header>
      <h1>{kind === 'archived' ? 'Archived lists' : 'Hidden lists'}</h1>
      <p className="note">
        {kind === 'archived'
          ? 'Archived lists are put away for everyone on them. Their jobs can be read but not changed, and they stay out of the All pink and All blue jobs views.'
          : 'Hidden lists are hidden only from you. Anyone else on the list still sees it as normal.'}
      </p>
      <ul className="lists">
        {lists.map(l => (
          <li key={l.id} className="shelf-row">
            <a className="list-row" href={`#/list/${l.id}`}>
              <span className="grow">
                <span className="list-name">{l.name}{l.locked && <span className="lock-tag" title="Locked"><Icon d={I.lock} size={14} /></span>}</span>
                <span className="meta">
                  {kind === 'archived' && l.archived_at
                    ? `Archived ${new Date(l.archived_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`
                    : `${Object.values(s.tasks).filter(t => t.list_id === l.id && !t.done).length} to do`}
                </span>
              </span>
            </a>
            {kind === 'archived'
              ? <button className="pill-btn" onClick={() => { store.archiveList(l.id, false); toast.show(`"${l.name}" is back on everyone's lists`, () => store.archiveList(l.id, true)) }}><Icon d={I.archive} size={16} />Unarchive</button>
              : <button className="pill-btn" onClick={() => { store.hideList(l.id, false); toast.show(`"${l.name}" is back on your lists`, () => store.hideList(l.id, true)) }}><Icon d={I.show} size={16} />Unhide</button>}
            {kind === 'archived' && l.owner === s.userId && (
              <button className="icon-btn bin" title="Delete list" aria-label={`Delete ${l.name}`} onClick={() => setDeleting(l)}><Icon d={I.bin} size={18} /></button>
            )}
          </li>
        ))}
      </ul>
      {lists.length === 0 && <p className="note">{s.ready ? (kind === 'archived' ? 'Nothing archived.' : 'Nothing hidden.') : 'Loading…'}</p>}
      {deleting && <DeleteSheet list={deleting} onClose={() => setDeleting(null)} />}
    </main>
  )
}

function JoinSheet({ onClose, initial = '' }: { onClose: () => void; initial?: string }) {
  const [code, setCode] = useState(initial)
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const join = async (e?: FormEvent) => {
    e?.preventDefault(); setBusy(true); setMsg(null)
    try { const id = await store.acceptInvite(code); onClose(); go(`#/list/${id}`) } catch (err) { setMsg((err as Error).message) }
    setBusy(false)
  }
  return (
    <Sheet title="Join a list" onClose={onClose}>
      <form className="stack" onSubmit={join}>
        <label className="field">Invite code<input autoCapitalize="characters" autoComplete="off" required value={code} onChange={e => setCode(e.target.value)} /></label>
        <button className="primary" disabled={busy || !code.trim()}>{busy ? 'Joining…' : 'Join'}</button>
        {msg && <p className="note error" role="alert">{msg}</p>}
      </form>
    </Sheet>
  )
}

// ---------- one list ----------
type Filter = 'all' | Colour

function sortOpen(a: Task, b: Task) {
  if (a.due && b.due) return a.due.localeCompare(b.due) || b.created_at.localeCompare(a.created_at)
  if (a.due) return -1
  if (b.due) return 1
  return b.created_at.localeCompare(a.created_at)
}

/** Sort open jobs by a list's manual order. Jobs not placed yet (new ones) go on top, sorted the usual way. */
function byOrder(order: string[]) {
  const pos = new Map(order.map((id, i) => [id, i]))
  return (a: Task, b: Task) => {
    const pa = pos.get(a.id), pb = pos.get(b.id)
    if (pa === undefined && pb === undefined) return sortOpen(a, b)
    if (pa === undefined) return -1
    if (pb === undefined) return 1
    return pa - pb
  }
}

/** Tick a job on or off. A repeating one leaves until its next date. */
const tickJob = (t: Task) => {
  if (!isRepeat(t)) { store.toggleTask(t); return }
  const { next, undo } = store.finishRepeat(t.id)
  toast.show(`Done. Back on ${dateLabel(next)}`, undo)
}
const skipJob = (t: Task) => {
  const { next, undo } = store.finishRepeat(t.id, true)
  toast.show(`Skipped. Back on ${dateLabel(next)}`, undo)
}
const deleteJob = (t: Task) => { store.deleteTask(t.id); toast.show(`Deleted "${t.text}"`, () => store.undoTaskDelete(t.id)) }

function ListScreen({ id }: { id: string }) {
  const s = useStore()
  const list = s.lists[id]
  const [filter, setFilter] = useState<Filter>('all')
  const [onlyOverdue, setOnlyOverdue] = useState(false)
  const [draft, setDraft] = useState('')
  const [showDone, setShowDone] = useState(false)
  const [share, setShare] = useState(false)
  const [menu, setMenu] = useState(false)
  const [editing, setEditing] = useState<Task | null>(null)
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [adding, setAdding] = useState(false)
  const [arranging, setArranging] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const look = useAddLook()
  const all = useMemo(() => Object.values(s.tasks).filter(t => t.list_id === id), [s.tasks, id])
  const backTo = list && isArchived(list) ? '#/archived' : list && isHidden(s, list.id) ? '#/hidden' : '#/'
  const backLabel = backTo === '#/archived' ? 'Archived' : backTo === '#/hidden' ? 'Hidden' : 'Job Lists'
  if (!list) {
    return <main className="screen"><button className="back" onClick={() => go('#/')}><Icon d={I.back} size={22} />Job Lists</button><p className="note">{s.ready ? 'This list is gone, or you are no longer on it.' : 'Loading…'}</p></main>
  }
  const match = (t: Task) => filter === 'all' || t.who === filter
  const order = taskOrder(s, id)
  const sorter = order.length ? byOrder(order) : sortOpen
  const open = all.filter(t => !t.done && match(t) && (!onlyOverdue || isOverdue(t))).sort(sorter)
  // Completed jobs are never overdue, so the Overdue filter hides them.
  const done = onlyOverdue ? [] : all.filter(t => t.done && match(t)).sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? ''))
  const members = s.members.filter(m => m.list_id === id)
  const add = (e: FormEvent) => {
    e.preventDefault()
    if (!draft.trim()) return
    store.addTask(id, draft.trim(), filter === 'all' ? null : filter); setDraft('')
    input.current?.focus() // stay open for the next one
  }
  // Focus inside the tap itself, so phones bring the keyboard up straight away.
  const openAdd = () => { input.current?.focus(); setAdding(true) }
  const closeAdd = () => { setAdding(false); setDraft(''); input.current?.blur() }
  const isOwner = list.owner === s.userId
  const readOnly = isReadOnly(list)
  const visible = showDone ? [...open, ...done] : open
  const picked = visible.filter(t => selected.has(t.id))
  const toggle = (t: Task) => setSelected(prev => {
    const next = new Set(prev)
    if (next.has(t.id)) next.delete(t.id); else next.add(t.id)
    return next
  })
  const startSelect = () => { closeAdd(); setSelected(new Set()); setSelecting(true) }
  const allOpen = all.filter(t => !t.done).sort(sorter)
  // Save the arranged open jobs, keeping the places of completed jobs that are still in the order.
  const saveOrder = (ids: string[]) => store.setTaskOrder(id, [...ids, ...order.filter(x => !ids.includes(x) && s.tasks[x]?.list_id === id)])
  const resetOrder = () => {
    store.setTaskOrder(id, []); setArranging(false)
    toast.show('Sorted by due date again', () => store.setTaskOrder(id, order))
  }
  const stopSelect = () => { setSelecting(false); setSelected(new Set()) }
  const rowProps = (t: Task) => selecting
    ? { t, selected: selected.has(t.id), onSelect: () => toggle(t), onEdit: () => toggle(t) }
    : { t, onEdit: () => setEditing(t) }
  return (
    <main className={`screen list-screen fab-${look.size}`}>
      <header className="top">
        <button className="back" onClick={() => go(backTo)}><Icon d={I.back} size={22} />{backLabel}</button>
        <span className="top-right">
          <button className="avatars-btn" aria-label="Sharing" onClick={() => setShare(true)}>
            {members.map(m => <Avatar key={m.user_id} p={s.profiles[m.user_id]} />)}
            <span className="avatar add"><Icon d={I.plus} size={14} width={2.4} /></span>
          </button>
          <button className="icon-btn" aria-label="List options" onClick={() => setMenu(true)}><Icon d={I.more} size={22} width={3} /></button>
        </span>
      </header>
      <ListTitle key={list.id} list={list} readOnly={readOnly} />
      {readOnly && (
        <div className="banner" role="status">
          <Icon d={list.locked ? I.lock : I.archive} size={18} />
          <span className="grow">
            {list.locked
              ? `Locked by ${ownerName(s, list)}. Nobody can change it until ${isOwner ? 'you unlock' : 'they unlock'} it.`
              : 'Archived. Unarchive it to make changes.'}
          </span>
          {list.locked && isOwner && <button className="link-btn" onClick={() => store.lockList(list.id, false)}>Unlock</button>}
          {!list.locked && <button className="link-btn" onClick={() => store.archiveList(list.id, false)}>Unarchive</button>}
        </div>
      )}
      <div className="chips-row">
        <div className="chips" role="group" aria-label="Show">
          {(['all', 'pink', 'blue'] as Filter[]).map(f => (
            <button key={f} className={`chip ${f} ${filter === f ? 'on' : ''}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
              <span className="dot" />{f === 'all' ? 'All' : f === 'pink' ? 'Pink' : 'Blue'}
            </button>
          ))}
          <OverdueChip on={onlyOverdue} onClick={() => setOnlyOverdue(!onlyOverdue)} />
        </div>
        {readOnly ? null : selecting
          ? <button className="text-btn select-btn" onClick={stopSelect}>Done</button>
          : arranging ? null : (
            <span className="list-tools">
              {allOpen.length > 1 && <button className="text-btn muted select-btn" onClick={() => { closeAdd(); setArranging(true) }}><Icon d={I.grip} size={18} width={3.2} />Order</button>}
              {all.length > 0 && <button className="text-btn muted select-btn" onClick={startSelect}><Icon d={I.select} size={18} />Select</button>}
            </span>
          )}
      </div>
      {arranging ? (
        <div className="tasks arrange-jobs">
          <p className="note">Drag <Icon d={I.grip} size={14} width={3.2} /> to put the jobs in order. Everyone on this list sees the same order. New jobs go at the top.</p>
          <Arrange items={allOpen.map(t => ({ id: t.id, name: t.text }))} onSave={saveOrder}
            render={(tid, name) => {
              const t = s.tasks[tid], due = t && dueInfo(t.due)
              return {
                label: (
                  <span className="grow arrange-job">
                    <span className={`who ${t?.who ?? 'none'}`} />
                    <span className="grow">{name}</span>
                    {due && <span className={`due ${due.late ? 'late' : ''} ${due.overdue ? 'overdue' : ''}`}>{due.label}</span>}
                  </span>
                ),
              }
            }} />
          <button className="primary arrange-done" onClick={() => setArranging(false)}>Done</button>
          {order.length > 0 && <button className="text-btn muted" onClick={resetOrder}>Sort by due date instead</button>}
        </div>
      ) : (
      <div className="tasks">
        <ul>{open.map(t => <TaskRow key={t.id} readOnly={readOnly} {...rowProps(t)} />)}</ul>
        {open.length === 0 && <p className="note">{onlyOverdue ? `Nothing overdue${filter === 'all' ? '' : ` for ${filter}`}.` : readOnly ? 'Nothing to do.' : filter === 'all' ? 'Nothing to do. Add something below.' : `No ${filter} jobs right now.`}</p>}
        {done.length > 0 && (
          <button className="text-btn muted" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
            {showDone ? 'Hide completed' : 'Show completed'} ({done.length})
          </button>
        )}
        {showDone && <ul>{done.map(t => <TaskRow key={t.id} readOnly={readOnly} {...rowProps(t)} />)}</ul>}
        {!readOnly && !selecting && all.length > 0 && <p className="note swipe-hint">Swipe a job left to delete it.</p>}
      </div>
      )}
      {readOnly || arranging ? null : selecting ? (
        <BulkBar picked={picked} onMoved={stopSelect} allPicked={visible.length > 0 && picked.length === visible.length}
          onAll={() => setSelected(new Set(picked.length === visible.length ? [] : visible.map(t => t.id)))} />
      ) : (
        <>
          <form className={`add-bar ${filter} ${adding ? 'open' : ''}`} onSubmit={add} aria-hidden={!adding}>
            <input ref={input} aria-label="New job" placeholder={filter === 'all' ? 'Add a job' : `Add a ${filter} job`} value={draft} tabIndex={adding ? 0 : -1}
              onChange={e => setDraft(e.target.value)} onKeyDown={e => e.key === 'Escape' && closeAdd()}
              onBlur={() => !draft.trim() && setAdding(false)} enterKeyHint="done" />
            <button className="add-btn" aria-label="Save job" tabIndex={adding ? 0 : -1}><Icon d={I.check} width={2.6} /></button>
          </form>
          {!adding && <AddButton look={look} tint={addTint(look, filter, store.me()?.colour)} onClick={openAdd} />}
        </>
      )}
      {editing && <TaskSheet t={s.tasks[editing.id] ?? editing} readOnly={readOnly} onClose={() => setEditing(null)} />}
      {share && <ShareSheet list={list} onClose={() => setShare(false)} />}
      {menu && <ListMenu list={list} isOwner={isOwner} onClose={() => setMenu(false)} />}
    </main>
  )
}

/** The list's name. Tap it to rename the list, unless it's locked or archived. */
function ListTitle({ list, readOnly }: { list: List; readOnly: boolean }) {
  const [name, setName] = useState<string | null>(null)
  const save = () => {
    const next = name?.trim()
    if (!readOnly && next && next !== list.name) store.renameList(list.id, next)
    setName(null)
  }
  if (readOnly) return <h1>{list.name}{list.locked && <span className="lock-tag big" title="Locked"><Icon d={I.lock} size={22} /></span>}</h1>
  if (name === null) return <h1><button className="title-btn" title="Rename list" onClick={() => setName(list.name)}>{list.name}<Icon d={I.pencil} size={20} width={2} /><span className="sr-only">, rename</span></button></h1>
  return (
    <form className="inline-add rename" onSubmit={e => { e.preventDefault(); save() }}>
      <input autoFocus aria-label="List name" maxLength={80} value={name} onChange={e => setName(e.target.value)}
        onBlur={save} onKeyDown={e => e.key === 'Escape' && setName(null)} enterKeyHint="done" />
      <button className="primary small">Save</button>
    </form>
  )
}

/** One tap to put a job in My Day or take it out, without opening it. My Day is personal, so it works on locked lists too. */
function DayToggle({ t }: { t: Task }) {
  const on = inMyDay(useStore(), t.id)
  const label = on ? 'In My Day. Tap to take it out' : 'Add to My Day'
  return (
    <button className={`day-toggle ${on ? 'on' : ''}`} aria-pressed={on} aria-label={`${label}: ${t.text}`} title={label}
      onClick={() => {
        if (on) store.removeFromMyDay(t.id); else store.addToMyDay([t.id])
        toast.show(on ? 'Taken out of My Day' : 'Added to My Day')
      }}>
      <span><Icon d={I.sun} size={18} width={2} /></span>
    </button>
  )
}

/** Little icons after a job's text: it has a note, it's in My Day (where the row has no My Day button to say so). */
function JobMarks({ t, hideDay }: { t: Task; hideDay?: boolean }) {
  const s = useStore()
  const note = !!noteOf(s, t), day = !hideDay && inMyDay(s, t.id), repeats = isRepeat(t)
  if (!note && !day && !repeats) return null
  return (
    <span className="task-marks">
      {repeats && <span role="img" aria-label={repeatLabel(t)} title={repeatLabel(t)}><Icon d={I.repeat} size={15} width={2} /></span>}
      {note && <span role="img" aria-label="Has notes" title="Has notes"><Icon d={I.note} size={15} width={2} /></span>}
      {day && <span role="img" aria-label="In My Day" title="In My Day"><Icon d={I.sun} size={15} width={2} /></span>}
    </span>
  )
}

/** Swiping a repeating job off a list only skips this turn. Removing it for good is done from the job itself. */
const swipeAway = (t: Task) => (isRepeat(t) ? skipJob(t) : deleteJob(t))

// Only one job row is swiped open at a time: opening another closes this one.
let closeOpenJob: (() => void) | null = null
const UNDER_JOB = 88 // width of the Delete button that a left swipe uncovers

/** Swipe a job left (touch) to uncover Delete; swipe it most of the way to delete straight away. */
function useJobSwipe(t: Task, enabled: boolean) {
  const [open, setOpen] = useState(false)
  const [drag, setDrag] = useState<number | null>(null)
  const g = useRef<{ x: number; y: number; base: number; axis: 'x' | 'y' | null } | null>(null)
  const moved = useRef(false)
  const front = useRef<HTMLDivElement>(null)
  const [close] = useState(() => () => setOpen(false))
  useEffect(() => () => { if (closeOpenJob === close) closeOpenJob = null }, [close])
  const setOpenOnly = (on: boolean) => {
    if (on && closeOpenJob && closeOpenJob !== close) closeOpenJob()
    closeOpenJob = on ? close : closeOpenJob === close ? null : closeOpenJob
    setOpen(on)
  }
  const rest = open ? -UNDER_JOB : 0
  const offset = drag ?? rest
  const handlers = enabled ? {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse') return // mouse users get the bin button instead
      g.current = { x: e.clientX, y: e.clientY, base: rest, axis: null }
      moved.current = false
    },
    onPointerMove: (e: React.PointerEvent) => {
      const st = g.current
      if (!st) return
      const dx = e.clientX - st.x, dy = e.clientY - st.y
      if (!st.axis) {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { st.axis = 'x'; front.current?.setPointerCapture(e.pointerId) }
        else if (Math.abs(dy) > 10) st.axis = 'y'
        else return
      }
      if (st.axis !== 'x') return
      moved.current = true
      const w = front.current?.offsetWidth ?? 400
      setDrag(Math.max(-w, Math.min(0, st.base + dx)))
    },
    onPointerUp: () => {
      const st = g.current
      g.current = null
      if (!st || st.axis !== 'x' || drag === null) { setDrag(null); return }
      const x = drag, w = front.current?.offsetWidth ?? 400
      setDrag(null)
      if (x < -w * 0.5) { setOpenOnly(false); swipeAway(t) }
      else setOpenOnly(x < -44)
    },
    onPointerCancel: () => { g.current = null; setDrag(null) },
    // A tap that ends a swipe, or a tap on an open row, just closes it.
    onClickCapture: (e: React.MouseEvent) => {
      if (moved.current || open) { e.preventDefault(); e.stopPropagation(); moved.current = false; setOpenOnly(false) }
    },
  } : {}
  return { open, offset, dragging: drag !== null, front, handlers }
}

function TaskRow({ t, onEdit, listName, selected, onSelect, readOnly, extra }: { t: Task; /** My Day's top 3 button. */ extra?: ReactNode; onEdit: () => void; listName?: string; selected?: boolean; onSelect?: () => void; readOnly?: boolean }) {
  const due = dueInfo(t.due)
  const overdue = !t.done && !!due?.overdue
  // Not in My Day (rows with extra), where taking a job out is the usual wish, not deleting it.
  const canDelete = !readOnly && !onSelect && !extra
  const sw = useJobSwipe(t, canDelete)
  if (onSelect) {
    return (
      <li className={`task selecting ${t.done ? 'done' : ''} ${selected ? 'picked' : ''} ${overdue ? 'overdue' : ''}`}>
        <button className="select-row" role="checkbox" aria-checked={!!selected} onClick={onSelect}>
          <span className="pick-box">{selected && <Icon d={I.check} size={13} width={3.2} />}</span>
          <span className="task-text">
            {t.text}<JobMarks t={t} />
            {listName && <span className="task-list">{listName}</span>}
          </span>
          {due && !t.done && <span className={`due ${due.late ? 'late' : ''} ${due.overdue ? 'overdue' : ''}`}>{due.label}</span>}
          <span className="who-btn" title={whoName(t.who)}><span className={`who ${t.who ?? 'none'}`} /></span>
        </button>
      </li>
    )
  }
  return (
    <li className={`task ${canDelete ? 'swipe' : ''} ${sw.dragging ? 'dragging' : ''} ${t.done ? 'done' : ''} ${overdue ? 'overdue' : ''}`}>
      {canDelete && (
        <div className="under under-right" aria-hidden={!sw.open} style={{ opacity: sw.offset < 0 ? 1 : 0 }}>
          <button className={`under-btn ${isRepeat(t) ? 'hide' : 'delete'}`} tabIndex={sw.open ? 0 : -1} onClick={() => swipeAway(t)} style={{ width: Math.max(UNDER_JOB, -sw.offset) }}>
            {isRepeat(t) ? <><Icon d={I.repeat} />Skip</> : <><Icon d={I.bin} />Delete</>}
          </button>
        </div>
      )}
      <div className="task-front swipe-front" ref={sw.front} style={{ transform: sw.offset ? `translateX(${sw.offset}px)` : undefined }} {...sw.handlers}>
      <button className="check-btn" aria-label={t.done ? `Mark "${t.text}" not done` : `Complete "${t.text}"`} disabled={readOnly} onClick={() => tickJob(t)}>
        <span className={`check ${t.who ?? 'none'}`}>{t.done && <Icon d={I.check} size={13} width={3.2} />}</span>
      </button>
      <button className="task-text" onClick={onEdit}>
        {t.text}<JobMarks t={t} hideDay={!!extra || !t.done} />
        {listName && <span className="task-list">{listName}</span>}
      </button>
      {due && !t.done && <span className={`due ${due.late ? 'late' : ''} ${due.overdue ? 'overdue' : ''}`}>{due.label}</span>}
      {!t.done && !extra && <DayToggle t={t} />}
      {!t.done && (
        <button className="who-btn" aria-label={readOnly ? whoName(t.who) : `${whoName(t.who)}. Tap to change`} title={whoName(t.who)} disabled={readOnly}
          onClick={() => store.updateTask(t.id, { who: NEXT[t.who ?? 'none'] })}>
          <span className={`who ${t.who ?? 'none'}`} />
        </button>
      )}
      {extra}
      {canDelete && (
        <span className="row-tools">
          {isRepeat(t)
            ? <button className="icon-btn" title="Skip this time" aria-label={`Skip "${t.text}" this time`} onClick={() => skipJob(t)}><Icon d={I.repeat} size={18} /></button>
            : <button className="icon-btn bin" title="Delete job" aria-label={`Delete "${t.text}"`} onClick={() => deleteJob(t)}><Icon d={I.bin} size={18} /></button>}
        </span>
      )}
      </div>
    </li>
  )
}

/** Bottom bar shown while selecting jobs: set colour or due date on all of them at once, or move them. */
function BulkBar({ picked, allPicked, onAll, onMoved }: { picked: Task[]; allPicked: boolean; onAll: () => void; onMoved: () => void }) {
  const [moving, setMoving] = useState(false)
  const ids = picked.map(t => t.id)
  const none = ids.length === 0
  const sameWho = picked.length > 0 && picked.every(t => t.who === picked[0].who) ? picked[0].who : undefined
  const sameDue = picked.length > 0 && picked.every(t => t.due === picked[0].due) ? picked[0].due : undefined
  return (
    <div className="bulk-bar" role="region" aria-label="Edit selected jobs">
      <div className="bulk-head">
        <span className="bulk-count" aria-live="polite">{none ? 'Tap jobs to select them' : `${ids.length} selected`}</span>
        <button className="link-btn" onClick={onAll}>{allPicked ? 'Select none' : 'Select all'}</button>
      </div>
      <fieldset className="seg" disabled={none}>
        <legend className="sr-only">Whose job</legend>
        {([null, 'pink', 'blue'] as Who[]).map(w => (
          <button type="button" key={w ?? 'none'} className={`seg-opt ${w ?? 'none'} ${sameWho === w ? 'on' : ''}`} aria-pressed={sameWho === w}
            onClick={() => store.updateTasks(ids, { who: w })}>
            <span className="dot" />{w === null ? 'Anyone' : w === 'pink' ? 'Pink' : 'Blue'}
          </button>
        ))}
      </fieldset>
      <span className="date-row">
        <label className="bulk-date">
          <span>Due</span>
          <input type="date" disabled={none} aria-label="Due date for selected jobs" value={sameDue ?? ''}
            onChange={e => { if (e.target.value) store.updateTasks(ids, { due: e.target.value }) }} />
        </label>
        <button type="button" className="text-btn muted" disabled={none || picked.every(t => !t.due)} onClick={() => store.updateTasks(ids, { due: null })}>Clear date</button>
      </span>
      <span className="bulk-actions">
        <button type="button" className="text-btn" disabled={none} onClick={() => { store.addToMyDay(ids); toast.show(`Added ${ids.length} ${ids.length === 1 ? 'job' : 'jobs'} to My Day`) }}>
          <Icon d={I.sun} size={18} width={2} />Add to My Day
        </button>
        <button type="button" className="text-btn" disabled={none} onClick={() => setMoving(true)}><Icon d={I.move} size={18} />Move</button>
      </span>
      {moving && <MoveSheet jobs={picked} onClose={() => setMoving(false)} onMoved={onMoved} />}
    </div>
  )
}

/** Pick the list to move jobs to. Moves them straight away, with Undo. */
function MoveSheet({ jobs, onClose, onMoved }: { jobs: Task[]; onClose: () => void; onMoved: () => void }) {
  const s = useStore()
  const order = useSyncExternalStore(moveOrder.subscribe, moveOrder.get)
  const others = Object.values(s.lists).filter(l => isActive(s, l) && jobs.some(t => t.list_id !== l.id))
  const updated = lastUpdated(s)
  const lists = others.filter(l => !isReadOnly(l)).sort((a, b) =>
    (order === 'recent' ? updated(b).localeCompare(updated(a)) : 0) || a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }))
  const move = (l: List) => {
    const undo = store.moveTasks(jobs.map(t => t.id), l.id)
    onMoved()
    toast.show(jobs.length === 1 ? `Moved to "${l.name}"` : `Moved ${jobs.length} jobs to "${l.name}"`, undo)
  }
  return (
    <Sheet title={jobs.length === 1 ? 'Move job' : `Move ${jobs.length} jobs`} onClose={onClose}>
      <nav className="menu-list" aria-label="Move to">
        {lists.map(l => (
          <button key={l.id} onClick={() => move(l)}>
            <span className="grow list-name">{l.name}</span>
            <span className="avatars">{s.members.filter(m => m.list_id === l.id).map(m => <Avatar key={m.user_id} p={s.profiles[m.user_id]} size={26} />)}</span>
          </button>
        ))}
      </nav>
      {lists.length === 0 && <p className="note">There's no other list to move to yet.</p>}
      {others.length > lists.length && <p className="note">Locked lists aren't shown, as jobs can't be added to them.</p>}
    </Sheet>
  )
}

function OverdueChip({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button className={`chip overdue ${on ? 'on' : ''}`} aria-pressed={on} onClick={onClick}>
      <span className="dot" />Overdue
    </button>
  )
}

const jobsHash = (colour: Filter, overdue: boolean) => `#/jobs/${colour}${overdue ? '/overdue' : ''}`

// ---------- every pink or blue (or overdue) job, across all lists ----------
function JobsScreen({ colour, overdue }: { colour: Filter; overdue: boolean }) {
  const s = useStore()
  const [showDone, setShowDone] = useState(false)
  const [editing, setEditing] = useState<Task | null>(null)
  const mine = Object.values(s.tasks).filter(t => (colour === 'all' || t.who === colour) && isActive(s, s.lists[t.list_id]))
  const open = mine.filter(t => !t.done && (!overdue || isOverdue(t))).sort(sortOpen)
  // Completed jobs are never overdue, so the Overdue view has no completed section.
  const done = overdue ? [] : mine.filter(t => t.done).sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? ''))
  const listCount = new Set(open.map(t => t.list_id)).size
  const row = (t: Task) => <TaskRow key={t.id} t={t} listName={s.lists[t.list_id]?.name} readOnly={isReadOnly(s.lists[t.list_id])} onEdit={() => setEditing(t)} />
  const what = overdue ? (colour === 'all' ? 'overdue jobs' : `overdue ${colour} jobs`) : colour === 'all' ? 'jobs' : `${colour} jobs`
  return (
    <main className="screen list-screen jobs-screen">
      <header className="top">
        <button className="back" onClick={() => go('#/')}><Icon d={I.back} size={22} />Job Lists</button>
      </header>
      <h1>
        {overdue
          ? <>Overdue{colour !== 'all' && <> <span className={`${colour}-t`}>{colour}</span> jobs</>}</>
          : <>All {colour !== 'all' && <span className={`${colour}-t`}>{colour}</span>} jobs</>}
      </h1>
      <div className="chips" role="group" aria-label="Show">
        {(['all', 'pink', 'blue'] as Filter[]).map(c => (
          <button key={c} className={`chip ${c} ${colour === c ? 'on' : ''}`} aria-pressed={colour === c} onClick={() => go(jobsHash(c, overdue))}>
            <span className="dot" />{c === 'all' ? 'All' : c === 'pink' ? 'Pink' : 'Blue'}
          </button>
        ))}
        <OverdueChip on={overdue} onClick={() => go(jobsHash(colour, !overdue))} />
      </div>
      {open.length > 0 && <p className="note">{open.length} {overdue ? 'overdue' : 'to do'} across {listCount} {listCount === 1 ? 'list' : 'lists'}</p>}
      <div className="tasks">
        <ul>{open.map(row)}</ul>
        {open.length === 0 && <p className="note">{s.ready ? `No ${what} right now.` : 'Loading…'}</p>}
        {done.length > 0 && (
          <button className="text-btn muted" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
            {showDone ? 'Hide completed' : 'Show completed'} ({done.length})
          </button>
        )}
        {showDone && <ul>{done.map(row)}</ul>}
      </div>
      {editing && <TaskSheet t={s.tasks[editing.id] ?? editing} readOnly={isReadOnly(s.lists[editing.list_id])} onClose={() => setEditing(null)} />}
    </main>
  )
}

// ---------- My Day ----------
/** The jobs in this person's My Day that they can still see, with their place in the top 3. */
function myDayJobs(s: S): { t: Task; top: number | null }[] {
  return currentEntries(s).flatMap(e => {
    const t = s.tasks[e.task_id]
    return t && isActive(s, s.lists[t.list_id]) ? [{ t, top: e.top }] : []
  })
}

function MyDayScreen() {
  const s = useStore()
  const [showDone, setShowDone] = useState(false)
  const [editing, setEditing] = useState<Task | null>(null)
  const [picking, setPicking] = useState(false)
  const jobs = myDayJobs(s)
  const top = jobs.filter(j => j.top !== null).sort((a, b) => a.top! - b.top!).map(j => j.t)
  const rest = jobs.filter(j => j.top === null).map(j => j.t)
  const open = rest.filter(t => !t.done).sort(sortOpen)
  const done = rest.filter(t => t.done).sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? ''))
  // Every top job is ticked and there's more to do: time to pick the next ones.
  const finished = top.length > 0 && top.every(t => t.done) && open.length > 0
  const full = top.length >= TOP
  const setTop = (ts: Task[]) => store.setTop(ts.map(t => t.id))
  const row = (t: Task) => {
    const place = top.indexOf(t)
    const extra = place >= 0
      ? <button className="top-btn" aria-label={`Number ${place + 1} in your top ${TOP}. Tap to take it out`} title={`Take out of top ${TOP}`} onClick={() => setTop(top.filter(x => x !== t))}><span className="top-num on">{place + 1}</span></button>
      : t.done ? <span /> : <button className="top-btn" disabled={full} aria-label={`Put "${t.text}" in your top ${TOP}`} title={full ? `Your top ${TOP} is full` : `Put in top ${TOP}`} onClick={() => setTop([...top, t])}><Icon d={I.flag} size={20} width={2} /></button>
    return <TaskRow key={t.id} t={t} listName={s.lists[t.list_id]?.name} readOnly={isReadOnly(s.lists[t.list_id])} onEdit={() => setEditing(t)} extra={extra} />
  }
  return (
    <main className="screen list-screen jobs-screen">
      <header className="top">
        <button className="back" onClick={() => go('#/')}><Icon d={I.back} size={22} />Job Lists</button>
      </header>
      <h1>My Day</h1>
      <label className="roll-row">
        <input type="checkbox" checked={rollover(s)} onChange={e => store.setRollover(e.target.checked)} />
        <span>Roll over to the next day<span className="meta">{rollover(s) ? 'My Day stays as it is until you untick this' : 'My Day clears at 1am. Jobs stay on their own lists'}</span></span>
      </label>
      <div className="tasks">
        {top.length > 0 && <>
          <div className="day-head"><h2>Top {TOP}</h2></div>
          <ul className="top-jobs">{top.map(row)}</ul>
        </>}
        {top.length === 0 && open.length > 0 && (
          <button className="text-btn" onClick={() => setPicking(true)}><Icon d={I.flag} size={18} width={2} />Pick your top {TOP}</button>
        )}
        <ul>{open.map(row)}</ul>
        {jobs.length === 0 && <p className="note">{s.ready ? 'Nothing in My Day yet. Open any job and tap Add to My Day.' : 'Loading…'}</p>}
        {jobs.length > 0 && jobs.every(j => j.t.done) && <p className="note">All done for today.</p>}
        {done.length > 0 && (
          <button className="text-btn muted" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
            {showDone ? 'Hide completed' : 'Show completed'} ({done.length})
          </button>
        )}
        {showDone && <ul>{done.map(row)}</ul>}
      </div>
      {(finished || picking) && !editing && (
        <TopPicker jobs={open} again={finished} onPick={ts => { setTop(ts); setPicking(false) }}
          onClose={() => { if (finished) setTop([]); setPicking(false) }} />
      )}
      {editing && <TaskSheet t={s.tasks[editing.id] ?? editing} readOnly={isReadOnly(s.lists[editing.list_id])} onClose={() => setEditing(null)} />}
    </main>
  )
}

/** Tap up to three jobs, in order. Opens by itself once the last top 3 are all ticked. */
function TopPicker({ jobs, again, onPick, onClose }: { jobs: Task[]; again: boolean; onPick: (ts: Task[]) => void; onClose: () => void }) {
  const s = useStore()
  const [ids, setIds] = useState<string[]>([])
  const picked = ids.flatMap(id => jobs.find(t => t.id === id) ?? [])
  const most = Math.min(TOP, jobs.length)
  return (
    <Sheet title={again ? `Top jobs done! Pick ${most} more` : `Pick your top ${most}`} onClose={onClose}>
      <p className="note">Tap the jobs that matter most, in order.</p>
      <div>
        {jobs.map(t => {
          const i = picked.indexOf(t)
          return (
            <button key={t.id} className="pick-top" aria-pressed={i >= 0} disabled={i < 0 && picked.length >= TOP}
              onClick={() => setIds(i >= 0 ? ids.filter(id => id !== t.id) : [...picked.map(p => p.id), t.id])}>
              <span className={`top-num ${i >= 0 ? 'on' : ''}`}>{i >= 0 ? i + 1 : ''}</span>
              <span className="grow">{t.text}<span className="task-list">{s.lists[t.list_id]?.name}</span></span>
              <span className={`who ${t.who ?? 'none'}`} />
            </button>
          )
        })}
      </div>
      <button className="primary" disabled={picked.length === 0} onClick={() => onPick(picked)}>Set my top {picked.length || most}</button>
      <button className="link-btn" onClick={onClose}>Not now</button>
    </Sheet>
  )
}

function TaskSheet(p: { t: Task; onClose: () => void; readOnly?: boolean }) {
  return isRepeat(p.t) ? <RepeatSheet {...p} /> : <JobSheet {...p} />
}

function JobSheet({ t, onClose, readOnly }: { t: Task; onClose: () => void; readOnly?: boolean }) {
  const s = useStore()
  const [text, setText] = useState(t.text)
  const save = () => { if (!readOnly && text.trim() && text.trim() !== t.text) store.updateTask(t.id, { text: text.trim() }) }
  // Compared with what was last saved here, so just looking at a job never overwrites someone else's newer note.
  const [notes, setNotes] = useState(() => noteOf(s, t))
  const savedNotes = useRef(notes)
  const saveNotes = () => {
    if (readOnly || notes.trim() === savedNotes.current.trim()) return
    savedNotes.current = notes
    store.setNotes(t.id, notes.trim())
  }
  const day = inMyDay(s, t.id)
  const close = () => { save(); saveNotes(); onClose() }
  const [moving, setMoving] = useState(false)
  if (moving && !readOnly) return <MoveSheet jobs={[t]} onClose={() => setMoving(false)} onMoved={close} />
  return (
    <Sheet title="Job" onClose={close}>
      <form className="stack" onSubmit={e => { e.preventDefault(); close() }}>
        {readOnly && <p className="note">This list is locked or archived, so this job can't be changed.</p>}
        <fieldset className="stack" disabled={readOnly}>
        <label className="field">Job<input value={text} maxLength={500} onChange={e => setText(e.target.value)} /></label>
        <fieldset className="seg">
          <legend>Whose job</legend>
          {([null, 'pink', 'blue'] as Who[]).map(w => (
            <button type="button" key={w ?? 'none'} className={`seg-opt ${w ?? 'none'} ${t.who === w ? 'on' : ''}`} aria-pressed={t.who === w}
              onClick={() => store.updateTask(t.id, { who: w })}>
              <span className="dot" />{w === null ? 'Anyone' : w === 'pink' ? 'Pink' : 'Blue'}
            </button>
          ))}
        </fieldset>
        <label className="field">Due date
          <span className="date-row">
            <input type="date" value={t.due ?? ''} onChange={e => store.updateTask(t.id, { due: e.target.value || null })} />
            {t.due && <button type="button" className="text-btn muted" onClick={() => store.updateTask(t.id, { due: null })}>Clear</button>}
          </span>
        </label>
        <label className="field">Notes<textarea value={notes} maxLength={5000} placeholder="Anything worth remembering" onChange={e => setNotes(e.target.value)} onBlur={saveNotes} /></label>
        </fieldset>
        {/* My Day is personal, so this works on locked lists too. */}
        <button type="button" className={`day-btn ${day ? 'on' : ''}`} aria-pressed={day} onClick={() => (day ? store.removeFromMyDay(t.id) : store.addToMyDay([t.id]))}>
          <Icon d={I.sun} size={20} width={2} />{day ? 'In My Day. Tap to remove' : 'Add to My Day'}
        </button>
        {!readOnly && <button type="button" className="day-btn" onClick={() => setMoving(true)}><Icon d={I.move} size={20} />Move</button>}
        <button className="primary">Done</button>
        {!readOnly && <button type="button" className="text-btn danger" onClick={() => { deleteJob(t); onClose() }}>Delete job</button>}
      </form>
    </Sheet>
  )
}

// ---------- repeating jobs ----------
const UNITS: RepeatUnit[] = ['day', 'week', 'month', 'year']

/** Every repeating job, whether it's waiting or due. The only place they're added. */
function RepeatScreen() {
  const s = useStore()
  const look = useAddLook()
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const jobs = [...s.waiting, ...Object.values(s.tasks).filter(isRepeat)].filter(t => isActive(s, s.lists[t.list_id]))
    .sort((a, b) => (a.due ?? '').localeCompare(b.due ?? '') || a.text.localeCompare(b.text))
  const open = jobs.find(t => t.id === editing)
  return (
    <main className={`screen lists-screen fab-${look.size}`}>
      <header className="top">
        <button className="back" onClick={() => go('#/')}><Icon d={I.back} size={22} />Job Lists</button>
      </header>
      <h1>Repeating jobs</h1>
      <p className="note">Each one turns up on its list when it's due. Tick it there and it's gone until next time.</p>
      <ul className="lists">
        {jobs.map(t => (
          <li key={t.id}>
            <button className="list-row repeat-row" onClick={() => setEditing(t.id)}>
              <span className={`who ${t.who ?? 'none'}`} title={whoName(t.who)} />
              <span className="grow">
                <span className="list-name">{t.text}</span>
                <span className="meta">{repeatLabel(t)} · {s.lists[t.list_id].name}</span>
              </span>
              <span className={`due ${isWaiting(t) ? '' : 'late'}`}>{isWaiting(t) ? dateLabel(t.due!) : 'On your list'}</span>
            </button>
          </li>
        ))}
      </ul>
      {jobs.length === 0 && <p className="note">{s.ready ? 'Nothing here yet. Tap + to add your first one.' : 'Loading…'}</p>}
      <AddButton look={look} tint={addTint(look, 'all', store.me()?.colour)} onClick={() => setAdding(true)} label="Add a repeating job" />
      {adding && <RepeatSheet onClose={() => setAdding(false)} />}
      {open && <RepeatSheet key={open.id} t={open} readOnly={isReadOnly(s.lists[open.list_id])} onClose={() => setEditing(null)} />}
    </main>
  )
}

/** Add a repeating job, or change one. */
function RepeatSheet({ t, onClose, readOnly }: { t?: Task; onClose: () => void; readOnly?: boolean }) {
  const s = useStore()
  const lists = inOrder(s, Object.values(s.lists).filter(l => l.id === t?.list_id || (isActive(s, l) && !isReadOnly(l))))
  const main = mainList(s)
  const [text, setText] = useState(t?.text ?? '')
  const [who, setWho] = useState<Who>(t?.who ?? null)
  const [every, setEvery] = useState(String(t?.repeat_every ?? 1))
  const [unit, setUnit] = useState<RepeatUnit>(t?.repeat_unit ?? 'week')
  const [due, setDue] = useState(t?.due ?? localDate())
  // Nothing is picked to begin with: each new job asks.
  const [from, setFrom] = useState<RepeatFrom | null>(t?.repeat_from ?? null)
  const [listId, setListId] = useState(t?.list_id ?? (lists.some(l => l.id === main?.id) ? main!.id : ''))
  const [notes, setNotes] = useState(() => (t ? noteOf(s, t) : ''))
  const n = Number(every)
  const ok = !!text.trim() && Number.isInteger(n) && n >= 1 && n <= 99 && !!due && !!from && !!listId
  const isDue = !!t && !isWaiting(t), day = !!t && inMyDay(s, t.id)
  const save = () => {
    if (!ok) return
    const f: RepeatFields = { list_id: listId, text: text.trim(), who, due, repeat_every: n, repeat_unit: unit, repeat_from: from!, notes: notes.trim() }
    if (!t) {
      store.addRepeat(f)
      const where = s.lists[listId]?.name
      toast.show(due <= localDate() ? `Added. It's on "${where}" now` : `Added. It'll be on "${where}" on ${dateLabel(due)}`)
      return
    }
    if (readOnly) return
    // Only what changed here, so someone else's change to the rest is kept.
    const { notes: note, ...rest } = f
    const patch = Object.fromEntries(Object.entries(rest).filter(([k, v]) => v !== t[k as keyof Task]))
    if (Object.keys(patch).length) store.updateTask(t.id, patch)
    if (note !== noteOf(s, t).trim()) store.setNotes(t.id, note)
  }
  // Closing a job you're changing keeps your changes, as on any job. Closing a new one drops it.
  const close = () => { if (t) save(); onClose() }
  return (
    <Sheet title={t ? 'Repeating job' : 'New repeating job'} onClose={close}>
      <form className="stack" onSubmit={e => { e.preventDefault(); if (ok || readOnly) { save(); onClose() } }}>
        {readOnly && <p className="note">This list is locked or archived, so this job can't be changed.</p>}
        <fieldset className="stack" disabled={readOnly}>
          <label className="field">Job<input value={text} maxLength={500} autoFocus={!t} placeholder="Put the bins out" onChange={e => setText(e.target.value)} /></label>
          <fieldset className="seg">
            <legend>Whose job</legend>
            {([null, 'pink', 'blue'] as Who[]).map(w => (
              <button type="button" key={w ?? 'none'} className={`seg-opt ${w ?? 'none'} ${who === w ? 'on' : ''}`} aria-pressed={who === w} onClick={() => setWho(w)}>
                <span className="dot" />{w === null ? 'Anyone' : w === 'pink' ? 'Pink' : 'Blue'}
              </button>
            ))}
          </fieldset>
          <div className="repeat-every">
            <label className="field">Every<input type="number" inputMode="numeric" min={1} max={99} value={every} onChange={e => setEvery(e.target.value)} /></label>
            <label className="field grow"><span className="sr-only">Days, weeks, months or years</span>
              <select value={unit} onChange={e => setUnit(e.target.value as RepeatUnit)}>
                {UNITS.map(u => <option key={u} value={u}>{n === 1 ? u : `${u}s`}</option>)}
              </select>
            </label>
          </div>
          <label className="field">{t ? 'Next due' : 'First due'}<input type="date" required value={due} onChange={e => setDue(e.target.value)} /></label>
          <fieldset className="seg">
            <legend>Count the next one from</legend>
            {([['due', 'The due date'], ['done', 'The day I tick it']] as [RepeatFrom, string][]).map(([v, label]) => (
              <button type="button" key={v} className={`seg-opt all ${from === v ? 'on' : ''}`} aria-pressed={from === v} onClick={() => setFrom(v)}>{label}</button>
            ))}
          </fieldset>
          <label className="field">Goes on
            <select required value={listId} onChange={e => setListId(e.target.value)}>
              {!listId && <option value="">Pick a list</option>}
              {lists.map(l => <option key={l.id} value={l.id}>{l.name}{l.id === main?.id ? ' (main list)' : ''}</option>)}
            </select>
          </label>
          <label className="field">Notes<textarea value={notes} maxLength={5000} placeholder="Anything worth remembering" onChange={e => setNotes(e.target.value)} /></label>
        </fieldset>
        {isDue && (
          <button type="button" className={`day-btn ${day ? 'on' : ''}`} aria-pressed={day} onClick={() => (day ? store.removeFromMyDay(t.id) : store.addToMyDay([t.id]))}>
            <Icon d={I.sun} size={20} width={2} />{day ? 'In My Day. Tap to remove' : 'Add to My Day'}
          </button>
        )}
        {isDue && !readOnly && <button type="button" className="day-btn" onClick={() => { save(); skipJob(t); onClose() }}><Icon d={I.repeat} size={20} width={2} />Skip this time</button>}
        <button className="primary" disabled={!ok && !readOnly}>{t ? 'Done' : 'Add repeating job'}</button>
        {!t && !ok && !!text.trim() && !from && <p className="note">Pick what the next one counts from.</p>}
        {t && !readOnly && <button type="button" className="text-btn danger" onClick={() => { deleteJob(t); onClose() }}>Delete, and stop repeating</button>}
      </form>
    </Sheet>
  )
}

function ShareSheet({ list, onClose }: { list: List; onClose: () => void }) {
  const s = useStore()
  const members = s.members.filter(m => m.list_id === list.id)
  const [code, setCode] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const link = code ? `${location.origin}${location.pathname}#/join/${code}` : ''
  const invite = async () => {
    setMsg(null)
    try { setCode(await store.createInvite(list.id)) } catch (err) { setMsg((err as Error).message) }
  }
  const send = async () => {
    const text = `Join my "${list.name}" list on PINK&BLUE: ${link} (code ${code})`
    if (navigator.share) { try { await navigator.share({ text }); return } catch { /* cancelled */ } }
    await navigator.clipboard?.writeText(text); setMsg('Copied. Paste it into a message to send it.')
  }
  return (
    <Sheet title={`Share “${list.name}”`} onClose={onClose}>
      <ul className="members">
        {members.map(m => {
          const p = s.profiles[m.user_id]
          return (
            <li key={m.user_id}>
              <Avatar p={p} size={36} />
              <span className="grow">{p?.name ?? 'Someone'}{m.user_id === s.userId ? ' (you)' : ''}</span>
              <span className="meta">{list.owner === m.user_id ? 'Owner' : 'Can edit'}</span>
            </li>
          )
        })}
      </ul>
      {code ? (
        <div className="stack">
          <p className="code" aria-label="Invite code">{code}</p>
          <button className="primary blue" onClick={send}><Icon d={I.link} size={18} />Send invite</button>
          <p className="note">The code works for 7 days. Whoever opens the link and signs in joins this list.</p>
        </div>
      ) : (
        <button className="primary blue" onClick={invite} disabled={DEMO}><Icon d={I.link} size={18} />Invite someone</button>
      )}
      {DEMO && <p className="note">Sharing works once the app is connected to its database.</p>}
      {msg && <p className="note" role="status">{msg}</p>}
      <p className="note">Pink jobs are for whoever's pink, blue jobs for whoever's blue, and grey jobs for whoever gets there first.</p>
    </Sheet>
  )
}

function ListMenu({ list, isOwner, onClose }: { list: List; isOwner: boolean; onClose: () => void }) {
  const s = useStore()
  const [name, setName] = useState(list.name)
  const [confirm, setConfirm] = useState<'delete' | 'leave' | null>(null)
  const archived = isArchived(list), hidden = isHidden(s, list.id)
  const done = (fn: () => void) => () => { fn(); onClose() }
  return (
    <Sheet title="List options" onClose={onClose}>
      <form className="stack" onSubmit={e => { e.preventDefault(); if (name.trim() && name.trim() !== list.name) store.renameList(list.id, name.trim()); onClose() }}>
        <label className="field">Name<input value={name} maxLength={80} disabled={!!list.locked} onChange={e => setName(e.target.value)} /></label>
        {!list.locked && <button className="primary">Save</button>}
      </form>
      <nav className="menu-list">
        {isActive(s, list) && (listPrefs(s).main === list.id ? (
          <button onClick={done(() => { store.setMainList(null); toast.show(`"${list.name}" is no longer your main list`, () => store.setMainList(list.id)) })}>
            <Star on /><span className="grow">Your main list<span className="meta">Tap to stop using it as your main list</span></span>
          </button>
        ) : (
          <button onClick={done(() => { const was = listPrefs(s).main; store.setMainList(list.id); toast.show(`"${list.name}" is now your main list`, () => store.setMainList(was)) })}>
            <Star on={false} /><span className="grow">Make this my main list<span className="meta">Jobs you add on the Job Lists screen go here</span></span>
          </button>
        ))}
        {isOwner ? (
          <button onClick={done(() => { store.lockList(list.id, !list.locked); toast.show(list.locked ? 'Unlocked. Anyone on the list can change it again.' : 'Locked. Nobody can change it until you unlock it.') })}>
            <Icon d={list.locked ? I.unlock : I.lock} />
            <span className="grow">{list.locked ? 'Unlock list' : 'Lock list'}<span className="meta">{list.locked ? 'Let people change it again' : 'Nobody can change it, you included, until you unlock it'}</span></span>
          </button>
        ) : list.locked && (
          <p className="note"><Icon d={I.lock} size={14} /> Locked by {ownerName(s, list)}. Only they can unlock it.</p>
        )}
        <button onClick={done(() => {
          if (archived) { store.archiveList(list.id, false); toast.show(`"${list.name}" is back on everyone's lists`, () => store.archiveList(list.id, true)) }
          else { archive(list); go('#/') }
        })}>
          <Icon d={I.archive} />
          <span className="grow">{archived ? 'Unarchive list' : 'Archive list'}<span className="meta">{archived ? 'Put it back for everyone' : 'Put it away for everyone. Jobs are kept'}</span></span>
        </button>
        <button onClick={done(() => {
          if (hidden) { store.hideList(list.id, false); toast.show(`"${list.name}" is back on your lists`, () => store.hideList(list.id, true)) }
          else { hide(list); go('#/') }
        })}>
          <Icon d={hidden ? I.show : I.hide} />
          <span className="grow">{hidden ? 'Unhide list' : 'Hide list'}<span className="meta">{hidden ? 'Show it on your lists again' : 'Only from your view. Others still see it'}</span></span>
        </button>
        {isOwner ? (
          <button className="danger" onClick={() => setConfirm('delete')}>
            <Icon d={I.bin} /><span className="grow">Delete list…<span className="meta">Removes it and its jobs for good</span></span>
          </button>
        ) : (
          <button className="danger" onClick={() => setConfirm('leave')}>
            <Icon d={I.back} /><span className="grow">Leave list…<span className="meta">Only {ownerName(s, list)} can delete it</span></span>
          </button>
        )}
      </nav>
      {confirm === 'leave' && (
        <div className="stack">
          <p className="note">Leave this list? You can rejoin with a new invite.</p>
          <button className="primary danger" onClick={() => { store.leaveList(list.id); onClose(); go('#/') }}>Leave list</button>
        </div>
      )}
      {confirm === 'delete' && <DeleteSheet list={list} onClose={() => { setConfirm(null); onClose() }} />}
    </Sheet>
  )
}

// ---------- shell ----------
function StatusBar() {
  const s = useStore()
  if (s.error) return <div className="status error" role="alert">{s.error}<button className="link-btn" onClick={() => store.clearError()}>OK</button></div>
  if (!s.online) return <div className="status">Offline. Changes will sync when you're back online.</div>
  return null
}

// ---------- Say a job (Home Screen button) ----------
// #/say listens and adds what you say. #/say?text=... adds that text straight away (the iPhone Shortcut
// dictates, then opens this). "... on the Shopping list" puts it on Shopping; otherwise it goes on
// "New jobs", which is made the first time. The job is pink or blue by whoever added it.
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
interface Added { taskId: string; text: string; listId: string; listName: string; colour: Colour | undefined }
function SayScreen({ text }: { text: string | null }) {
  const s = useStore()
  const me = store.me()
  const [heard, setHeard] = useState('')
  const [hearing, setHearing] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [typed, setTyped] = useState('')
  const [added, setAdded] = useState<Added | null>(null)
  const stop = useRef<(() => void) | null>(null)
  const done = useRef(false)

  const save = (said: string) => {
    const st = view()
    const lists = Object.values(st.lists).filter(l => isActive(st, l) && !isReadOnly(l))
    const newJobs = lists.find(l => l.name.trim().toLowerCase() === NEW_JOBS.toLowerCase())
    // "New jobs" can be named even before it exists.
    const { text: job, list } = parseSpoken<{ name: string; id?: string }>(said, newJobs ? lists : [...lists, { name: NEW_JOBS }])
    if (!job) { setMsg("I didn't catch a job there. Try again?"); return }
    const target = list?.id ? list : newJobs
    const listId = target?.id ?? store.createList(NEW_JOBS)
    const colour = store.me()?.colour
    const taskId = store.addTask(listId, job, colour ?? null)
    setAdded({ taskId, text: job, listId, listName: target?.name ?? NEW_JOBS, colour })
    setMsg(null); setHeard(''); setTyped('')
  }

  const startListening = () => {
    if (!canListen) { setMsg('This browser can’t listen. Type the job, or tap the microphone on your keyboard.'); return }
    setAdded(null); setMsg(null); setHeard(''); setHearing(true)
    stop.current = listen(setHeard, (said, error) => {
      setHearing(false); stop.current = null
      if (said) save(said)
      else if (error === 'not-allowed' || error === 'service-not-allowed') setMsg('Microphone is blocked. Allow it for this site, or type the job below.')
      else setMsg((error && error !== 'no-speech' && error !== 'aborted' ? `Couldn’t listen (${error}). Tap to try again.` : 'I didn’t hear anything. Tap to try again.')
        + (IOS ? ' If the mic keeps playing up on iPhone, the Say a job Shortcut is more reliable (see the setup steps).' : ''))
    })
  }

  // Once your lists have loaded: add the text the Shortcut sent, or start listening.
  useEffect(() => {
    if (!s.ready || done.current) return
    done.current = true
    if (text) {
      save(text)
      history.replaceState(null, '', '#/say') // so a reload doesn't add it twice
    } else startListening()
    return () => stop.current?.()
  }, [s.ready])

  const undo = () => {
    if (!added) return
    store.deleteTask(added.taskId)
    toast.show('Job removed'); setAdded(null)
  }
  const tint = me?.colour ?? ''
  return (
    <main className="screen say-screen">
      <button className="back" onClick={() => go('#/')}><Icon d={I.back} size={22} />Job Lists</button>
      <h1>Say a job</h1>
      <p className="note">Say the job, like “Buy milk”. To pick a list, end with its name: “Buy milk on Shopping”. Otherwise it goes on <b>{NEW_JOBS}</b>.</p>
      {!s.ready && <p className="note">Loading your lists…</p>}
      {added && (
        <div className={`say-added ${added.colour ?? ''}`} role="status">
          <span className={`who ${added.colour ?? ''}`} />
          <div className="grow">
            <div className="say-job">{added.text}</div>
            <div className="note">Added to <b>{added.listName}</b></div>
          </div>
        </div>
      )}
      {added && (
        <div className="row-btns">
          <button className="text-btn" onClick={undo}>Undo</button>
          <a className="text-btn" href={`#/list/${added.listId}`}>Open {added.listName}</a>
        </div>
      )}
      <button className={`say-mic ${tint} ${hearing ? 'on' : ''}`} disabled={!s.ready}
        onClick={() => (hearing ? stop.current?.() : startListening())}
        aria-label={hearing ? 'Stop listening' : added ? 'Say another job' : 'Start listening'}>
        <Icon d={I.mic} size={44} width={2} />
      </button>
      <p className="say-heard" aria-live="polite">{hearing ? (heard || 'Listening…') : added ? 'Tap to say another' : 'Tap and speak'}</p>
      {msg && <p className="note error">{msg}</p>}
      <form className="inline-add" onSubmit={e => { e.preventDefault(); if (typed.trim()) save(typed) }}>
        <input aria-label="Or type the job" placeholder="Or type it here" value={typed} onChange={e => setTyped(e.target.value)} enterKeyHint="done" />
        <button className="primary small" disabled={!typed.trim() || !s.ready}>Add</button>
      </form>
    </main>
  )
}

export default function App() {
  const s = useStore()
  const hash = useHash()
  const joinCode = hash.match(/^#\/join\/([A-Za-z0-9]+)/)?.[1]
  const listId = hash.match(/^#\/list\/([\w-]+)/)?.[1]
  const jobsRoute = hash.match(/^#\/jobs\/(all|pink|blue)(\/overdue)?$/)
  const jobs = jobsRoute?.[1] as Filter | undefined
  const say = hash.match(/^#\/say(?:\?(.*))?$/)
  const sayText = say?.[1] ? new URLSearchParams(say[1]).get('text') : null
  const shelf = hash.match(/^#\/(archived|hidden)$/)?.[1] as 'archived' | 'hidden' | undefined
  const me = store.me()
  const colour = me?.colour
  useEffect(() => applyTheme(loadTheme(colour)), [colour])
  const [recovering, setRecovering] = useState(RECOVERY)
  let body: ReactNode
  if (!s.ready && !s.userId) body = <main className="screen center"><Wordmark /></main>
  else if (!s.userId) body = <AuthScreen />
  else if (recovering && !DEMO) body = <RecoveryScreen onDone={() => { setRecovering(false); go('#/') }} />
  else if (!me) body = (
    <main className="screen center">
      <Wordmark />
      <h1>Welcome</h1>
      <p className="note">Pick your colour. Jobs tagged with it are yours.</p>
      <ProfileForm me={null} />
    </main>
  )
  else if (joinCode) body = <><ListsScreen /><JoinSheet initial={joinCode} onClose={() => go('#/')} /></>
  else if (say) body = <SayScreen key={hash} text={sayText?.trim() || null} />
  else if (listId) body = <ListScreen id={listId} />
  else if (jobs) body = <JobsScreen colour={jobs} overdue={!!jobsRoute?.[2]} />
  else if (shelf) body = <ShelfScreen kind={shelf} />
  else if (hash === '#/my-day') body = <MyDayScreen />
  else if (hash === '#/repeating' && store.repeatsReady()) body = <RepeatScreen />
  else if (hash === '#/settings') body = <SettingsScreen />
  else if (hash === '#/list-settings') body = <ListSettingsScreen />
  else body = <ListsScreen />
  const offer = s.userId && me && !recovering && !DEMO ? <PasskeyOffer /> : null
  return <>{body}{offer}<StatusBar /><Toaster /></>
}
