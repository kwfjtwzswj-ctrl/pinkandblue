import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Colour, List, Member, Op, Profile, State, Task, Who } from './types'

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const DEMO = !URL || !KEY
const CACHE = 'pinkandblue-cache-v1'

const empty: State = {
  ready: false, userId: null, email: null, profiles: {}, lists: {}, members: [], tasks: {},
  outbox: [], online: typeof navigator === 'undefined' ? true : navigator.onLine, error: null,
}

function uid() { return crypto.randomUUID() }
function now() { return new Date().toISOString() }

/** Apply one change to a state snapshot. Used for optimistic updates and to replay unsent changes after a refresh. */
function apply(s: State, op: Op): State {
  const key = op.table === 'tasks' ? 'tasks' : op.table === 'lists' ? 'lists' : op.table === 'profiles' ? 'profiles' : null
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
      return { ...s, lists: coll as Record<string, List>, tasks, members: s.members.filter(m => m.list_id !== op.match.id) }
    }
  }
  return { ...s, [key]: coll }
}

class Store {
  state: State = empty
  private listeners = new Set<() => void>()
  private sb: SupabaseClient | null = DEMO ? null : createClient(URL!, KEY!)
  private flushing = false
  private refreshTimer: ReturnType<typeof setTimeout> | null = null

  constructor() {
    try {
      const cached = localStorage.getItem(CACHE)
      if (cached) this.state = { ...empty, ...JSON.parse(cached), ready: false, error: null }
    } catch { /* ignore a bad cache */ }
    this.state.online = navigator.onLine
    window.addEventListener('online', () => { this.set({ online: true }); this.flush(); this.refresh() })
    window.addEventListener('offline', () => this.set({ online: false }))
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { this.flush(); this.refresh() } })
    setInterval(() => this.flush(), 15000)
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
    const [p, l, m, t] = await Promise.all([
      sb.from('profiles').select('id,name,colour'),
      sb.from('lists').select('id,name,owner,created_at'),
      sb.from('list_members').select('list_id,user_id'),
      sb.from('tasks').select('id,list_id,text,who,due,done,done_at,created_by,created_at'),
    ])
    const err = p.error || l.error || m.error || t.error
    if (err) { if (navigator.onLine) this.set({ error: err.message }); return }
    let s: State = {
      ...this.state,
      error: null,
      profiles: Object.fromEntries((p.data as Profile[]).map(x => [x.id, x])),
      lists: Object.fromEntries((l.data as List[]).map(x => [x.id, x])),
      members: m.data as Member[],
      tasks: Object.fromEntries((t.data as Task[]).map(x => [x.id, x])),
    }
    for (const op of this.state.outbox) s = apply(s, op)
    this.state = s
    this.set({})
  }

  private push(...ops: Op[]) {
    let s = this.state
    for (const op of ops) s = apply(s, op)
    this.state = s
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
        if (op.kind === 'insert') ({ error } = await sb.from(op.table).insert(op.row))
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
  }
  async signUp(email: string, password: string) {
    const { data, error } = await this.sb!.auth.signUp({ email, password, options: { emailRedirectTo: location.origin } })
    if (error) throw error
    return !data.session // true when the account still needs its email confirmed
  }
  async signOut() {
    if (this.sb) await this.sb.auth.signOut()
    localStorage.removeItem(CACHE)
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
  deleteList(id: string) { this.push({ kind: 'delete', table: 'lists', match: { id } }) }
  leaveList(id: string) {
    this.push({ kind: 'delete', table: 'list_members', match: { list_id: id, user_id: this.state.userId! } })
    const lists = { ...this.state.lists }; delete lists[id]
    this.set({ lists })
  }

  addTask(list_id: string, text: string, who: Who) {
    const row: Task = { id: uid(), list_id, text, who, due: null, done: false, done_at: null, created_by: this.state.userId!, created_at: now() }
    this.push({ kind: 'insert', table: 'tasks', row: row as unknown as Record<string, unknown> })
  }
  updateTask(id: string, patch: Partial<Task>) { this.push({ kind: 'update', table: 'tasks', id, patch }) }
  /** Apply the same change to several tasks at once (bulk edit). */
  updateTasks(ids: string[], patch: Partial<Task>) {
    if (ids.length) this.push(...ids.map(id => ({ kind: 'update' as const, table: 'tasks' as const, id, patch })))
  }
  toggleTask(t: Task) { this.updateTask(t.id, { done: !t.done, done_at: t.done ? null : now() }) }
  deleteTask(id: string) { this.push({ kind: 'delete', table: 'tasks', match: { id } }) }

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
