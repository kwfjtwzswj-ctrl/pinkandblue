import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { undoSeconds } from './toast'
import { TOP, currentEntries, inMyDay, myDayDate } from './myDay'
import { comeBack, dayOf, isRepeat, localDate } from './repeat'
import type { Colour, List, ListPrefs, Member, MyDayEntry, Op, Profile, RepeatFields, State, Task, Who } from './types'

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const DEMO = !URL || !KEY
const CACHE = 'pinkandblue-cache-v1'
/** True when this page was opened from a "reset your password" email link. Read before Supabase clears the link. */
export const RECOVERY = typeof location !== 'undefined' && /type=recovery/.test(location.hash)
/** True when this page was opened from a sign-in email link. Read before Supabase clears the link. */
const LINK_SIGN_IN = typeof location !== 'undefined' && /type=(magiclink|signup)/.test(location.hash)
/** Can this browser make and use passkeys? */
export const PASSKEYS = typeof window !== 'undefined' && 'PublicKeyCredential' in window && !!navigator.credentials
/** Set when someone signs in without a passkey, so the app can offer to add one on this device. */
const OFFER_PASSKEY = 'pb.offerPasskey'
/** Set once this device has a passkey for this person, so we stop offering. */
const PASSKEY_HERE = 'pb.passkeyHere'
if (LINK_SIGN_IN) localStorage.setItem(OFFER_PASSKEY, '1')

/** A short name for this device, used to label its passkey, e.g. "iPhone" or "Windows PC". */
export function deviceName() {
  const ua = navigator.userAgent
  if (/iPhone/.test(ua)) return 'iPhone'
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad'
  if (/Android/.test(ua)) return 'Android phone'
  if (/Windows/.test(ua)) return 'Windows PC'
  if (/Macintosh/.test(ua)) return 'Mac'
  return 'This device'
}

/** Turn browser and server passkey errors into plain words. Returns null when the person just cancelled. */
function passkeyMessage(err: { name?: string; code?: string; message?: string }) {
  const code = err.code ?? ''
  if (err.name === 'NotAllowedError' || code === 'ERROR_CEREMONY_ABORTED' || /not allowed|cancel|timed out/i.test(err.message ?? '')) return null
  if (code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED') return 'This device already has a passkey for you.'
  if (code === 'ERROR_INVALID_DOMAIN' || code === 'ERROR_INVALID_RP_ID') return "Passkeys aren't switched on for this web address yet."
  if (/passkey.*(disabled|not enabled)/i.test(err.message ?? '')) return "Passkeys aren't switched on in Supabase yet."
  return err.message || 'Something went wrong with the passkey.'
}

const empty: State = {
  ready: false, userId: null, email: null, profiles: {}, lists: {}, members: [], tasks: {}, hidden: [], pendingDeletes: {}, pendingTaskDeletes: {}, localPrefs: { order: [], main: null },
  myDay: [], myDayOnServer: false, notesOnServer: false, repeatsOnServer: false, localNotes: {}, localRollover: false, touched: {}, localTaskOrder: {},
  outbox: [], online: typeof navigator === 'undefined' ? true : navigator.onLine, error: null,
}

/** Has the database got the list_order and main_list columns yet (list-order.sql)? */
const prefsInProfile = (p: Profile | undefined): p is Profile => !!p && 'main_list' in p

/** This person's list order and main list: from their profile once list-order.sql has run, else from this device. */
export function listPrefs(s: State): ListPrefs {
  const me = s.userId ? s.profiles[s.userId] : undefined
  if (prefsInProfile(me)) return { order: me.list_order ?? [], main: me.main_list ?? null }
  return s.localPrefs ?? { order: [], main: null }
}

/** Has the database got the lists.task_order column yet (task-order.sql)? */
const orderInList = (l: List | undefined): l is List => !!l && 'task_order' in l

/** The jobs' manual order on a list (task ids, top first). Empty means nobody has ordered it: sort by due date. */
export function taskOrder(s: State, listId: string): string[] {
  const l = s.lists[listId]
  if (orderInList(l)) return l.task_order ?? []
  return s.localTaskOrder?.[listId] ?? []
}

/**
 * When a list last changed: a job added or ticked by anyone, or any change made on this device.
 * The database doesn't record when a job is edited, so other people's edits don't count.
 */
export function lastUpdated(s: State): (l: List) => string {
  const at: Record<string, string> = {}
  // Compared as moments, since the server and this device write the same time differently.
  const seen = (id: string, time: string | null | undefined) => { if (time && (!at[id] || Date.parse(time) > Date.parse(at[id]))) at[id] = time }
  for (const l of Object.values(s.lists)) { seen(l.id, l.created_at); seen(l.id, s.touched[l.id]) }
  for (const t of Object.values(s.tasks)) { seen(t.list_id, t.created_at); seen(t.list_id, t.done_at) }
  return l => new Date(at[l.id] ?? l.created_at).toISOString()
}

/** The lists a change affects: both of them when it moves a job. */
function listsIn(s: State, op: Op): string[] {
  if (op.table === 'lists') return op.kind === 'insert' ? [op.row.id as string] : op.kind === 'update' ? [op.id] : []
  if (op.table !== 'tasks') return []
  if (op.kind === 'insert') return [op.row.list_id as string]
  const was = s.tasks[op.kind === 'update' ? op.id : op.match.id]?.list_id
  const to = op.kind === 'update' ? op.patch.list_id as string | undefined : undefined
  return [was, to].filter(id => id !== undefined)
}

function uid() { return crypto.randomUUID() }
function now() { return new Date().toISOString() }

/** Apply one change to a state snapshot. Used for optimistic updates and to replay unsent changes after a refresh. */
function apply(s: State, op: Op): State {
  if (op.table === 'my_day') {
    if (op.kind === 'upsert') return { ...s, myDay: [...s.myDay.filter(e => e.task_id !== op.row.task_id), op.row] }
    if (op.kind === 'delete') return { ...s, myDay: s.myDay.filter(e => !(e.task_id === op.match.task_id && (!op.match.day || e.day === op.match.day))) }
    return s
  }
  const key = op.table === 'tasks' ? 'tasks' : op.table === 'lists' ? 'lists' : op.table === 'profiles' ? 'profiles' : null
  if (op.table === 'hidden_lists') {
    const id = op.kind === 'insert' ? op.row.list_id as string : op.kind === 'delete' ? op.match.list_id : null
    if (!id) return s
    const rest = s.hidden.filter(x => x !== id)
    return { ...s, hidden: op.kind === 'insert' ? [...rest, id] : rest }
  }
  if (op.table === 'list_members') {
    if (op.kind === 'insert') return { ...s, members: [...s.members, op.row as unknown as Member] }
    if (op.kind === 'delete') {
      const m = op.match
      return { ...s, members: s.members.filter(x => !(x.list_id === m.list_id && x.user_id === m.user_id)) }
    }
    return s
  }
  if (!key) return s
  const coll = { ...(s[key] as Record<string, unknown>) }
  if (op.kind === 'insert') coll[op.row.id as string] = op.row
  else if (op.kind === 'update') { if (coll[op.id]) coll[op.id] = { ...(coll[op.id] as object), ...op.patch } }
  else if (op.kind === 'delete') {
    delete coll[op.match.id]
    if (op.table === 'lists') {
      const tasks = Object.fromEntries(Object.entries(s.tasks).filter(([, t]) => t.list_id !== op.match.id))
      return {
        ...s, lists: coll as Record<string, List>, tasks,
        members: s.members.filter(m => m.list_id !== op.match.id), hidden: s.hidden.filter(x => x !== op.match.id),
      }
    }
  }
  return { ...s, [key]: coll }
}

class Store {
  state: State = empty
  private listeners = new Set<() => void>()
  private sb: SupabaseClient | null = DEMO ? null : createClient(URL!, KEY!)
  private flushing = false
  private day = myDayDate()
  private date = localDate()
  private refreshTimer: ReturnType<typeof setTimeout> | null = null

  constructor() {
    try {
      const cached = localStorage.getItem(CACHE)
      if (cached) this.state = { ...empty, ...JSON.parse(cached), ready: false, error: null }
    } catch { /* ignore a bad cache */ }
    this.state.online = navigator.onLine
    window.addEventListener('online', () => { this.set({ online: true }); this.flush(); this.refresh() })
    window.addEventListener('offline', () => this.set({ online: false }))
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { this.checkDay(); this.flush(); this.refresh() } })
    setInterval(() => { this.checkDay(); this.commitDeletes(); this.flush() }, 15000)
    setTimeout(() => this.commitDeletes(), 0)
    this.init()
  }

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn) } }
  get = () => this.state

  private set(patch: Partial<State>) {
    this.state = { ...this.state, ...patch }
    const { ready: _r, error: _e, ...persist } = this.state
    try { localStorage.setItem(CACHE, JSON.stringify(persist)) } catch { /* storage full */ }
    this.listeners.forEach(f => f())
  }

  private async init() {
    if (!this.sb) {
      // Demo mode: everything stays on this device.
      if (!this.state.userId) this.set({ userId: 'me', email: 'demo@local' })
      this.set({ ready: true })
      this.clearOldDays()
      return
    }
    const { data } = await this.sb.auth.getSession()
    this.onSession(data.session?.user ?? null)
    this.sb.auth.onAuthStateChange((_e, session) => this.onSession(session?.user ?? null))
    this.sb.channel('changes')
      .on('postgres_changes', { event: '*', schema: 'public' }, () => this.scheduleRefresh())
      .subscribe()
  }

  private onSession(user: { id: string; email?: string } | null) {
    if (!user) { this.state = { ...empty, ready: true, online: navigator.onLine }; this.set({}); return }
    if (user.id !== this.state.userId) this.state = { ...empty, online: navigator.onLine }
    this.set({ userId: user.id, email: user.email ?? null })
    this.refresh().finally(() => this.set({ ready: true }))
  }

  private scheduleRefresh() {
    if (this.refreshTimer) clearTimeout(this.refreshTimer)
    this.refreshTimer = setTimeout(() => this.refresh(), 250)
  }

  /** Reload everything this user can see, then re-apply changes that haven't reached the server yet. */
  async refresh() {
    const sb = this.sb
    if (!sb || !this.state.userId) return
    const [p, l, m, t, h, d] = await Promise.all([
      // '*' so the app keeps working before list-order.sql has been run.
      sb.from('profiles').select('*'),
      // '*' so the app keeps working before archive-hide-lock.sql has been run.
      sb.from('lists').select('*'),
      sb.from('list_members').select('list_id,user_id'),
      // '*' so the app keeps working before notes-my-day.sql has been run.
      sb.from('tasks').select('*'),
      sb.from('hidden_lists').select('list_id'),
      sb.from('my_day').select('user_id,task_id,day,top'),
    ])
    const err = p.error || l.error || m.error || t.error
    if (err) { if (navigator.onLine) this.set({ error: err.message }); return }
    const tasks = t.data as Task[]
    let s: State = {
      ...this.state,
      error: null,
      profiles: Object.fromEntries((p.data as Profile[]).map(x => [x.id, x])),
      lists: Object.fromEntries((l.data as List[]).map(x => [x.id, x])),
      members: m.data as Member[],
      tasks: Object.fromEntries(tasks.map(x => [x.id, x])),
      // Missing table (migration not run yet) just means nothing is hidden.
      hidden: h.error ? [] : (h.data as { list_id: string }[]).map(x => x.list_id),
      // Missing table (migration not run yet), or a one-off failure: keep what this device has.
      myDay: d.error || !this.state.myDayOnServer ? this.state.myDay : d.data as MyDayEntry[],
      // With no jobs at all we can't tell, so leave it as it was.
      notesOnServer: tasks.length ? 'notes' in tasks[0] : this.state.notesOnServer,
      repeatsOnServer: tasks.length ? 'repeat_unit' in tasks[0] : this.state.repeatsOnServer,
    }
    for (const op of this.state.outbox) s = apply(s, op)
    this.state = s
    this.set({})
    // Order or main list set on this device before list-order.sql was run: move it into the profile once.
    const me = s.userId ? s.profiles[s.userId] : undefined, local = s.localPrefs
    if (prefsInProfile(me) && !me.list_order?.length && !me.main_list && (local.order.length || local.main)) {
      this.saveListPrefs({ order: local.order, main: local.main })
      this.set({ localPrefs: { order: [], main: null } })
    }
    // Same for job orders set on this device before task-order.sql was run.
    const moved = Object.entries(s.localTaskOrder ?? {}).filter(([id]) => orderInList(s.lists[id]))
    if (moved.length) {
      for (const [id, order] of moved) if (!s.lists[id].task_order?.length && order.length) this.setTaskOrder(id, order)
      const localTaskOrder = { ...this.state.localTaskOrder }
      for (const [id] of moved) delete localTaskOrder[id]
      this.set({ localTaskOrder })
    }
    this.moveNotesToServer()
    this.reviveRepeats()
    if (!d.error) {
      if (!this.state.myDayOnServer) this.moveMyDayToServer(d.data as MyDayEntry[])
      this.clearOldDays()
    }
  }

  /** Notes written on this device before notes-my-day.sql was run: move them into the database once. */
  private moveNotesToServer() {
    const { notesOnServer, localNotes, tasks, lists } = this.state
    if (!notesOnServer) return
    // Locked or archived lists refuse changes, so their notes wait here until they're opened up again.
    const ids = Object.keys(localNotes).filter(id => tasks[id] && !lists[tasks[id].list_id]?.locked && !lists[tasks[id].list_id]?.archived_at)
    if (!ids.length) return
    const rest = { ...localNotes }
    for (const id of ids) delete rest[id]
    this.push(...ids.map(id => ({ kind: 'update' as const, table: 'tasks' as const, id, patch: { notes: localNotes[id] || null } })))
    this.set({ localNotes: rest })
  }
  /** The my_day table has just appeared: send this device's My Day to it, and add what other devices put there. */
  private moveMyDayToServer(there: MyDayEntry[]) {
    const here = this.state.myDay
    const roll = this.state.localRollover
    this.set({ myDayOnServer: true, myDay: [...there.filter(e => !here.some(x => x.task_id === e.task_id)), ...here], localRollover: false })
    this.push(...here.filter(e => this.state.tasks[e.task_id]).map(row => ({ kind: 'upsert' as const, table: 'my_day' as const, row })))
    const me = this.me()
    if (roll && me) this.push({ kind: 'update', table: 'profiles', id: me.id, patch: { my_day_rollover: true } })
  }

  private push(...ops: Op[]) {
    let s = this.state
    const touched = { ...s.touched }
    for (const op of ops) {
      for (const id of listsIn(s, op)) touched[id] = now()
      s = apply(s, op)
    }
    this.state = { ...s, touched }
    this.set({ outbox: this.sb ? [...this.state.outbox, ...ops] : [] })
    this.flush()
  }

  /** Send queued changes in order. Stops at the first network failure and tries again later. */
  async flush() {
    const sb = this.sb
    if (!sb || this.flushing || !this.state.userId) return
    this.flushing = true
    try {
      while (this.state.outbox.length) {
        const op = this.state.outbox[0]
        let error: { code?: string; message: string } | null = null
        if (op.kind === 'upsert') ({ error } = await sb.from(op.table).upsert(op.row))
        else if (op.kind === 'insert') ({ error } = await sb.from(op.table).insert(op.row))
        else if (op.kind === 'update') ({ error } = await sb.from(op.table).update(op.patch).eq('id', op.id))
        else ({ error } = await sb.from(op.table).delete().match(op.match))
        if (error && error.code !== '23505') {
          // No code means the request never reached the server: keep it and retry later.
          if (!error.code) break
          this.set({ error: `Couldn't save a change: ${error.message}` })
        }
        this.set({ outbox: this.state.outbox.slice(1) })
      }
    } finally { this.flushing = false }
  }

  // ---------- auth ----------
  async signIn(email: string, password: string) {
    const { error } = await this.sb!.auth.signInWithPassword({ email, password })
    if (error) throw error
    localStorage.setItem(OFFER_PASSKEY, '1')
  }
  /** Sign in with a passkey: Face ID, Touch ID, a fingerprint, or a phone's QR code on a PC. No email needed. Resolves false if the person cancelled. */
  async signInWithPasskey() {
    const { error } = await this.sb!.auth.signInWithPasskey()
    if (!error) { localStorage.setItem(PASSKEY_HERE, '1'); localStorage.removeItem(OFFER_PASSKEY); return true }
    const msg = passkeyMessage(error)
    if (msg) throw new Error(msg)
    return false
  }
  /** Email a sign-in link (and a code, if the email template includes one). With create false it won't make a new account. */
  async sendSignInEmail(email: string, create = false) {
    const { error } = await this.sb!.auth.signInWithOtp({ email, options: { shouldCreateUser: create, emailRedirectTo: location.origin + location.pathname } })
    if (error) {
      if (/signups? not allowed|not found/i.test(error.message)) throw new Error(`There's no account for ${email}. Check the spelling, or create one.`)
      throw error
    }
  }
  /** Sign in with the code from the sign-in email, for when the email template includes {{ .Token }}. */
  async verifyEmailCode(email: string, code: string) {
    const { error } = await this.sb!.auth.verifyOtp({ email, token: code.replace(/\D/g, ''), type: 'email' })
    if (error) throw new Error(/expired|invalid/i.test(error.message) ? "That code didn't work. It may have expired, so ask for a new one." : error.message)
    localStorage.setItem(OFFER_PASSKEY, '1')
  }

  // ---------- passkeys ----------
  /** Should we offer to add a passkey on this device? */
  shouldOfferPasskey = () => PASSKEYS && !DEMO && localStorage.getItem(OFFER_PASSKEY) === '1' && localStorage.getItem(PASSKEY_HERE) !== '1'
  dismissPasskeyOffer = () => { localStorage.removeItem(OFFER_PASSKEY); this.listeners.forEach(f => f()) }
  /** Make a passkey on this device for the signed-in person and label it. Resolves false if they cancelled. */
  async addPasskey() {
    const { data, error } = await this.sb!.auth.registerPasskey()
    if (error) {
      const msg = passkeyMessage(error)
      if (msg === 'This device already has a passkey for you.') localStorage.setItem(PASSKEY_HERE, '1')
      if (msg) throw new Error(msg)
      return false
    }
    localStorage.setItem(PASSKEY_HERE, '1'); localStorage.removeItem(OFFER_PASSKEY)
    if (data?.id) await this.sb!.auth.passkey.update({ passkeyId: data.id, friendlyName: deviceName() })
    this.listeners.forEach(f => f())
    return true
  }
  async listPasskeys() {
    const { data, error } = await this.sb!.auth.passkey.list()
    if (error) throw error
    return data ?? []
  }
  async removePasskey(passkeyId: string) {
    const { error } = await this.sb!.auth.passkey.delete({ passkeyId })
    if (error) throw error
    // We can't tell which device a passkey lives on, so let this device offer again if it no longer has one.
    localStorage.removeItem(PASSKEY_HERE)
  }
  async signUp(email: string, password: string) {
    const { data, error } = await this.sb!.auth.signUp({ email, password, options: { emailRedirectTo: location.origin } })
    if (error) throw error
    return !data.session // true when the account still needs its email confirmed
  }
  /** Email a link that signs this person in so they can set a new password. Says nothing about whether the email has an account. */
  async sendPasswordReset(email: string) {
    const { error } = await this.sb!.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })
    if (error) throw error
  }
  /** Set a new password. Pass the current one to check it first (from Settings); a reset link has already proved who you are. */
  async changePassword(next: string, current?: string) {
    if (current !== undefined) {
      const { error } = await this.sb!.auth.signInWithPassword({ email: this.state.email ?? '', password: current })
      if (error) throw new Error('That current password is not right.')
    }
    const { error } = await this.sb!.auth.updateUser({ password: next })
    if (error) throw error
  }
  async signOut() {
    if (this.sb) await this.sb.auth.signOut()
    localStorage.removeItem(CACHE)
    localStorage.removeItem(OFFER_PASSKEY)
    this.state = { ...empty, ready: true }
    if (!this.sb) this.state.userId = 'me'
    this.set({})
  }

  // ---------- data ----------
  me(): Profile | null { return this.state.userId ? this.state.profiles[this.state.userId] ?? null : null }

  saveProfile(name: string, colour: Colour) {
    const id = this.state.userId!
    if (this.state.profiles[id]) this.push({ kind: 'update', table: 'profiles', id, patch: { name, colour } })
    else this.push({ kind: 'insert', table: 'profiles', row: { id, name, colour } })
  }

  /** Save this person's list order and/or main list (to their profile, or this device until list-order.sql has run). */
  private saveListPrefs(patch: Partial<ListPrefs>) {
    const me = this.me() ?? undefined
    if (prefsInProfile(me)) {
      const row: Record<string, unknown> = {}
      if (patch.order) row.list_order = patch.order
      if (patch.main !== undefined) row.main_list = patch.main
      this.push({ kind: 'update', table: 'profiles', id: me.id, patch: row })
    } else this.set({ localPrefs: { ...listPrefs(this.state), ...patch } })
  }
  /** Put this person's lists in this order (list ids, top first). */
  setListOrder(order: string[]) { this.saveListPrefs({ order }) }
  /** Make a list this person's main list, or pass null for none. */
  setMainList(id: string | null) { this.saveListPrefs({ main: id }) }

  createList(name: string): string {
    const id = uid(), owner = this.state.userId!
    this.push(
      { kind: 'insert', table: 'lists', row: { id, name, owner, created_at: now() } },
    )
    // The server adds the owner as a member itself; mirror that locally.
    this.state = apply(this.state, { kind: 'insert', table: 'list_members', row: { list_id: id, user_id: owner } })
    this.set({})
    return id
  }
  renameList(id: string, name: string) { this.push({ kind: 'update', table: 'lists', id, patch: { name } }) }
  /** Archive or unarchive a list, for everyone on it. */
  archiveList(id: string, on: boolean) { this.push({ kind: 'update', table: 'lists', id, patch: { archived_at: on ? now() : null } }) }
  /** Hide or unhide a list from this person's own view only. */
  hideList(id: string, on: boolean) {
    const list_id = id, user_id = this.state.userId!
    if (on === this.state.hidden.includes(id)) return
    this.push(on
      ? { kind: 'insert', table: 'hidden_lists', row: { user_id, list_id } }
      : { kind: 'delete', table: 'hidden_lists', match: { user_id, list_id } })
  }
  /** Lock or unlock a list. Only its creator can (the database checks this too). */
  lockList(id: string, on: boolean) { this.push({ kind: 'update', table: 'lists', id, patch: { locked: on } }) }
  /**
   * Delete a list permanently, for everyone. It vanishes straight away, but the database
   * delete waits for this person's undo time so Undo can still bring it back.
   */
  deleteList(id: string) {
    const secs = undoSeconds()
    if (secs === 0) { this.push({ kind: 'delete', table: 'lists', match: { id } }); return }
    this.set({ pendingDeletes: { ...this.state.pendingDeletes, [id]: Date.now() + secs * 1000 } })
    setTimeout(() => this.commitDeletes(), secs * 1000 + 50)
  }
  undoDelete(id: string) {
    const { [id]: _gone, ...rest } = this.state.pendingDeletes
    this.set({ pendingDeletes: rest })
  }
  /** Send the deletes whose undo time has run out (also catches ones left over if the app was closed). */
  private commitDeletes() {
    if (!this.state.userId) return
    const ready = (m: Record<string, number> | undefined) => Object.entries(m ?? {}).filter(([, at]) => at <= Date.now()).map(([id]) => id)
    const due = ready(this.state.pendingDeletes), dueTasks = ready(this.state.pendingTaskDeletes)
    if (!due.length && !dueTasks.length) return
    const pendingDeletes = { ...this.state.pendingDeletes }, pendingTaskDeletes = { ...this.state.pendingTaskDeletes }
    for (const id of due) delete pendingDeletes[id]
    for (const id of dueTasks) delete pendingTaskDeletes[id]
    this.state = { ...this.state, pendingDeletes, pendingTaskDeletes }
    this.push(
      ...due.filter(id => this.state.lists[id]).map(id => ({ kind: 'delete' as const, table: 'lists' as const, match: { id } })),
      ...dueTasks.filter(id => this.state.tasks[id]).map(id => ({ kind: 'delete' as const, table: 'tasks' as const, match: { id } })),
    )
  }
  leaveList(id: string) {
    this.push({ kind: 'delete', table: 'list_members', match: { list_id: id, user_id: this.state.userId! } })
    const lists = { ...this.state.lists }; delete lists[id]
    this.set({ lists })
  }

  /** Add a job and return its id. */
  addTask(list_id: string, text: string, who: Who): string {
    const row: Task = { id: uid(), list_id, text, who, due: null, done: false, done_at: null, created_by: this.state.userId!, created_at: now() }
    this.push({ kind: 'insert', table: 'tasks', row: row as unknown as Record<string, unknown> })
    return row.id
  }
  updateTask(id: string, patch: Partial<Task>) { this.updateTasks([id], patch) }
  /** Apply the same change to several tasks at once (bulk edit). */
  updateTasks(ids: string[], patch: Partial<Task>) {
    const ops = ids.flatMap(id => {
      const t = this.state.tasks[id]
      let p = patch
      if (t && isRepeat(t) && 'due' in patch) {
        // A repeating job always has a next date, and a new date also sets the day of the month it comes back on.
        const { due, ...rest } = patch
        p = due ? { repeat_day: dayOf(due), ...patch } : rest
      }
      return Object.keys(p).length ? [{ kind: 'update' as const, table: 'tasks' as const, id, patch: p }] : []
    })
    if (ops.length) this.push(...ops)
  }
  // ---------- repeating jobs (see repeat.ts) ----------
  repeatsReady = () => DEMO || this.state.repeatsOnServer
  addRepeat(f: RepeatFields) {
    const row: Task = {
      ...f, notes: f.notes || null, repeat_day: dayOf(f.due),
      id: uid(), done: false, done_at: null, created_by: this.state.userId!, created_at: now(),
    }
    this.push({ kind: 'insert', table: 'tasks', row: row as unknown as Record<string, unknown> })
  }
  /**
   * Tick a repeating job (or skip this turn): it leaves its list and My Day until its next date.
   * Returns that date and a way to undo.
   */
  finishRepeat(id: string, skip = false): { next: string; undo: () => void } {
    const t = this.state.tasks[id], patch = comeBack(t), next = patch.due
    const day = this.state.myDay.find(e => e.task_id === id)
    const before = { due: t.due, done: false, done_at: t.done_at, repeat_day: t.repeat_day }
    this.push({ kind: 'update', table: 'tasks', id, patch: { ...patch, ...(skip ? {} : { done_at: now() }) } })
    if (day) this.removeFromMyDay(id)
    return {
      next,
      undo: () => {
        // Leave it alone if it has been changed or deleted since.
        if (this.state.tasks[id]?.due !== next) return
        this.push({ kind: 'update', table: 'tasks', id, patch: before })
        if (day) this.putInMyDay([day])
      },
    }
  }
  /** A device still on an older version of the app ticks a repeating job off like any other. Set it going again. */
  private reviveRepeats() {
    const { tasks, lists } = this.state
    const stuck = Object.values(tasks).filter(t => isRepeat(t) && t.done && lists[t.list_id] && !lists[t.list_id].locked && !lists[t.list_id].archived_at)
    if (stuck.length) this.push(...stuck.map(t => ({
      kind: 'update' as const, table: 'tasks' as const, id: t.id, patch: comeBack(t, localDate(t.done_at ? new Date(t.done_at) : undefined)),
    })))
  }

  /** Move jobs to another list. Returns a function that puts them back where they were. */
  moveTasks(ids: string[], list_id: string): () => void {
    const from = ids.flatMap(id => { const t = this.state.tasks[id]; return t && t.list_id !== list_id ? [{ id, list_id: t.list_id }] : [] })
    this.updateTasks(from.map(f => f.id), { list_id })
    return () => {
      // Leave alone any job that has since been deleted or moved on, or whose old list can't take it back.
      const back = from.filter(f => {
        const l = this.state.lists[f.list_id]
        return this.state.tasks[f.id]?.list_id === list_id && l && !l.locked && !l.archived_at
      })
      if (back.length) this.push(...back.map(f => ({ kind: 'update' as const, table: 'tasks' as const, id: f.id, patch: { list_id: f.list_id } })))
    }
  }
  toggleTask(t: Task) { this.updateTask(t.id, { done: !t.done, done_at: t.done ? null : now() }) }
  /**
   * Delete a job. It vanishes straight away, but the database delete waits for this
   * person's undo time so Undo can still bring it back.
   */
  deleteTask(id: string) {
    const secs = undoSeconds()
    if (secs === 0) { this.push({ kind: 'delete', table: 'tasks', match: { id } }); return }
    this.set({ pendingTaskDeletes: { ...this.state.pendingTaskDeletes, [id]: Date.now() + secs * 1000 } })
    setTimeout(() => this.commitDeletes(), secs * 1000 + 50)
  }
  undoTaskDelete(id: string) {
    const { [id]: _gone, ...rest } = this.state.pendingTaskDeletes
    this.set({ pendingTaskDeletes: rest })
  }
  /** Put a list's jobs in this order (task ids, top first), for everyone on the list. Pass [] to go back to sorting by due date. */
  setTaskOrder(listId: string, order: string[]) {
    const l = this.state.lists[listId]
    if (orderInList(l)) this.push({ kind: 'update', table: 'lists', id: listId, patch: { task_order: order } })
    else this.set({ localTaskOrder: { ...this.state.localTaskOrder, [listId]: order } })
  }

  /** Save a job's note (an empty one removes it). */
  setNotes(id: string, notes: string) {
    if (DEMO || this.state.notesOnServer) this.updateTask(id, { notes: notes || null })
    else this.set({ localNotes: { ...this.state.localNotes, [id]: notes } })
  }

  // ---------- My Day (each person's own) ----------
  /** Change My Day: through the queue once the my_day table exists, else only on this device. */
  private pushMyDay(ops: Op[]) {
    if (!ops.length) return
    if (this.state.myDayOnServer) { this.push(...ops); return }
    let s = this.state
    for (const op of ops) s = apply(s, op)
    this.set({ myDay: s.myDay })
  }
  private putInMyDay(rows: MyDayEntry[]) { this.pushMyDay(rows.map(row => ({ kind: 'upsert', table: 'my_day', row }))) }
  /** Redraw when My Day turns over at 1am, and tidy away the old one. */
  private checkDay() {
    // Repeating jobs turn up, and jobs become overdue, at midnight.
    if (this.date !== localDate()) { this.date = localDate(); this.set({}) }
    if (this.day === myDayDate()) return
    this.day = myDayDate()
    this.set({})
    if (this.sb) this.refresh(); else this.clearOldDays()
  }
  /**
   * Remove entries from days gone by, unless My Day rolls over. Only run on fresh data: rollover may have been
   * ticked on another device. The day is part of the match, so a job added again since then is left alone.
   */
  private clearOldDays() {
    const keep = new Set(currentEntries(this.state))
    this.pushMyDay(this.state.myDay.filter(e => !keep.has(e))
      .map(e => ({ kind: 'delete', table: 'my_day', match: { user_id: e.user_id, task_id: e.task_id, day: e.day } })))
  }
  /** Put jobs in My Day. Ones already there keep their place. */
  addToMyDay(ids: string[]) {
    const user_id = this.state.userId!, day = myDayDate()
    this.putInMyDay(ids.filter(id => !inMyDay(this.state, id)).map(task_id => ({ user_id, task_id, day, top: null })))
  }
  removeFromMyDay(id: string) {
    this.pushMyDay([{ kind: 'delete', table: 'my_day', match: { user_id: this.state.userId!, task_id: id } }])
  }
  /** Tick or untick "roll over". Unticking makes everything count as today's, so it clears at the next 1am and not on the spot. */
  setRollover(on: boolean) {
    if (on) this.clearOldDays()
    else this.putInMyDay(currentEntries(this.state).map(e => ({ ...e, day: myDayDate() })))
    const me = this.me()
    if (me && 'my_day_rollover' in me) this.push({ kind: 'update', table: 'profiles', id: me.id, patch: { my_day_rollover: on } })
    else this.set({ localRollover: on })
  }
  /** Make these jobs the top 3, in this order. Any others lose their place. */
  setTop(ids: string[]) {
    const place = (id: string) => { const i = ids.slice(0, TOP).indexOf(id); return i < 0 ? null : i + 1 }
    this.putInMyDay(currentEntries(this.state).filter(e => e.top !== place(e.task_id)).map(e => ({ ...e, top: place(e.task_id) })))
  }

  async createInvite(list_id: string): Promise<string> {
    const code = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('')
    if (!this.sb) return code
    const { error } = await this.sb.from('invites').insert({ code, list_id })
    if (error) throw error
    return code
  }
  async acceptInvite(code: string): Promise<string> {
    if (!this.sb) throw new Error('Sharing needs the online version.')
    const { data, error } = await this.sb.rpc('accept_invite', { c: code.trim().toUpperCase() })
    if (error) throw error
    await this.refresh()
    return data as string
  }
  clearError() { this.set({ error: null }) }
}

export const store = new Store()
