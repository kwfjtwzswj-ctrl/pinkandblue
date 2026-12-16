import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { DEMO, store } from './store'
import { addLook, type AddLook } from './addButton'
import type { Colour, List, Profile, Task, Who } from './types'
import { DEFAULT_THEME, PRESETS, contrast, loadTheme, sameTheme, saveTheme, type Theme } from './theme'

const useStore = () => useSyncExternalStore(store.subscribe, store.get)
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
}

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

function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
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
function AuthScreen() {
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setMsg(null)
    try {
      if (mode === 'in') await store.signIn(email, password)
      else if (await store.signUp(email, password)) setMsg('Check your email and tap the link to confirm, then sign in here.')
    } catch (err) { setMsg((err as Error).message) }
    setBusy(false)
  }
  return (
    <main className="screen center">
      <Wordmark />
      <h1>{mode === 'in' ? 'Sign in' : 'Create account'}</h1>
      <form className="stack" onSubmit={submit}>
        <label className="field">Email<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label className="field">Password<input type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} minLength={6} required value={password} onChange={e => setPassword(e.target.value)} /></label>
        <button className="primary" disabled={busy}>{busy ? 'One moment…' : mode === 'in' ? 'Sign in' : 'Create account'}</button>
        {msg && <p className="note" role="status">{msg}</p>}
        <button type="button" className="link-btn" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setMsg(null) }}>
          {mode === 'in' ? 'New here? Create an account' : 'Already have an account? Sign in'}
        </button>
      </form>
    </main>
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

// ---------- theme ----------
/** Background and text colour for this device. Changes apply straight away. */
function ThemePicker() {
  const [theme, setTheme] = useState<Theme>(loadTheme)
  const pick = (t: Theme) => { setTheme(t); saveTheme(t) }
  const custom = !PRESETS.some(p => sameTheme(p.theme, theme))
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
      {custom && <button type="button" className="text-btn muted" onClick={() => pick(DEFAULT_THEME)}>Reset to Classic</button>}
    </fieldset>
  )
}

// The big add button on a list. `tint` is the colour it takes on that screen.
function AddButton({ look, tint, onClick, preview }: { look: AddLook; tint: 'pink' | 'blue' | 'ink'; onClick?: () => void; preview?: boolean }) {
  const icon = look.size === 'huge' ? 34 : 28
  return (
    <button type="button" className={`fab ${look.shape} ${look.size} ${tint} ${preview ? 'preview' : ''}`} onClick={onClick}
      aria-label={look.shape === 'round' ? 'Add task' : undefined} tabIndex={preview ? -1 : undefined} aria-hidden={preview || undefined}>
      <Icon d={I.plus} size={icon} width={3} />{look.shape === 'pill' && <span>Add task</span>}
    </button>
  )
}

function addTint(look: AddLook, filter: Filter, mine: Colour | undefined): 'pink' | 'blue' | 'ink' {
  if (look.colour === 'black') return 'ink'
  if (look.colour === 'mine') return mine ?? 'ink'
  return filter === 'all' ? 'ink' : filter
}

function AddButtonPicker({ mine }: { mine: Colour | undefined }) {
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
      <div className="add-preview"><AddButton look={look} tint={addTint(look, 'all', mine)} preview /></div>
      {opts('shape', 'Shape', [['round', 'Round'], ['pill', 'With words']])}
      {opts('size', 'Size', [['big', 'Big'], ['huge', 'Huge']])}
      {opts('colour', 'Colour', [['auto', 'Match filter'], ['mine', 'My colour'], ['black', 'Black']])}
    </section>
  )
}

// ---------- lists ----------
function ListsScreen() {
  const s = useStore()
  const me = store.me()
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [joining, setJoining] = useState(false)
  const [settings, setSettings] = useState(false)
  const lists = Object.values(s.lists).sort((a, b) => a.created_at.localeCompare(b.created_at))
  const create = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    const id = store.createList(name.trim()); setName(''); setAdding(false); go(`#/list/${id}`)
  }
  return (
    <main className="screen">
      <header className="top">
        <Wordmark />
        <button className="icon-btn" aria-label="Settings" onClick={() => setSettings(true)}><Avatar p={me ?? undefined} size={32} /></button>
      </header>
      <h1>Lists</h1>
      <JobTiles />
      <ul className="lists">
        {lists.map(l => <ListRow key={l.id} l={l} />)}
      </ul>
      {lists.length === 0 && !adding && <p className="note">No lists yet. Make one, or join your partner's with their invite code.</p>}
      {adding ? (
        <form className="inline-add" onSubmit={create}>
          <input autoFocus aria-label="List name" placeholder="List name" value={name} onChange={e => setName(e.target.value)} onBlur={() => !name && setAdding(false)} />
          <button className="primary small">Create</button>
        </form>
      ) : (
        <div className="row-btns">
          <button className="text-btn" onClick={() => setAdding(true)}><Icon d={I.plus} size={18} />New list</button>
          <button className="text-btn muted" onClick={() => setJoining(true)}><Icon d={I.link} size={18} />Join with a code</button>
        </div>
      )}
      {joining && <JoinSheet onClose={() => setJoining(false)} />}
      {settings && (
        <Sheet title="You" onClose={() => setSettings(false)}>
          <ProfileForm me={me} onDone={() => setSettings(false)} />
          <ThemePicker />
          <AddButtonPicker mine={me?.colour} />
          {!DEMO && <p className="note">Signed in as {s.email}</p>}
          <button className="text-btn danger" onClick={() => store.signOut()}>{DEMO ? 'Clear demo data' : 'Sign out'}</button>
        </Sheet>
      )}
    </main>
  )
}

function JobTiles() {
  const s = useStore()
  const open = Object.values(s.tasks).filter(t => !t.done && s.lists[t.list_id])
  const nOverdue = open.filter(isOverdue).length
  return (
    <nav className="job-tiles" aria-label="Jobs across all lists">
      {(['pink', 'blue'] as Colour[]).map(c => {
        const n = open.filter(t => t.who === c).length
        return (
          <a key={c} className={`job-tile ${c}`} href={`#/jobs/${c}`}>
            <span className="dot" />
            <span className="grow">
              <span className="job-tile-name">All {c} jobs</span>
              <span className="meta">{n === 0 ? 'Nothing to do' : `${n} to do`}</span>
            </span>
            <Icon d={I.next} size={16} />
          </a>
        )
      })}
      <a className="job-tile overdue" href="#/jobs/all/overdue">
        <span className="dot" />
        <span className="grow">
          <span className="job-tile-name">Overdue</span>
          <span className="meta">{nOverdue === 0 ? 'Nothing overdue' : `${nOverdue} overdue`}</span>
        </span>
        <Icon d={I.next} size={16} />
      </a>
    </nav>
  )
}

function ListRow({ l }: { l: List }) {
  const s = useStore()
  const open = Object.values(s.tasks).filter(t => t.list_id === l.id && !t.done)
  const pink = open.filter(t => t.who === 'pink').length, blue = open.filter(t => t.who === 'blue').length
  const members = s.members.filter(m => m.list_id === l.id)
  return (
    <li>
      <a className="list-row" href={`#/list/${l.id}`}>
        <span className="grow">
          <span className="list-name">{l.name}</span>
          <span className="meta">
            {open.length} to do
            {pink > 0 && <> · <span className="pink-t">{pink} pink</span></>}
            {blue > 0 && <> · <span className="blue-t">{blue} blue</span></>}
          </span>
        </span>
        <span className="avatars">{members.map(m => <Avatar key={m.user_id} p={s.profiles[m.user_id]} size={26} />)}</span>
        <Icon d={I.next} size={16} />
      </a>
    </li>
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
  const input = useRef<HTMLInputElement>(null)
  const look = useAddLook()
  const all = useMemo(() => Object.values(s.tasks).filter(t => t.list_id === id), [s.tasks, id])
  if (!list) {
    return <main className="screen"><button className="back" onClick={() => go('#/')}><Icon d={I.back} size={22} />Lists</button><p className="note">{s.ready ? 'This list is gone, or you are no longer on it.' : 'Loading…'}</p></main>
  }
  const match = (t: Task) => filter === 'all' || t.who === filter
  const open = all.filter(t => !t.done && match(t) && (!onlyOverdue || isOverdue(t))).sort(sortOpen)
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
  const visible = showDone ? [...open, ...done] : open
  const picked = visible.filter(t => selected.has(t.id))
  const toggle = (t: Task) => setSelected(prev => {
    const next = new Set(prev)
    if (next.has(t.id)) next.delete(t.id); else next.add(t.id)
    return next
  })
  const startSelect = () => { closeAdd(); setSelected(new Set()); setSelecting(true) }
  const stopSelect = () => { setSelecting(false); setSelected(new Set()) }
  const rowProps = (t: Task) => selecting
    ? { t, selected: selected.has(t.id), onSelect: () => toggle(t), onEdit: () => toggle(t) }
    : { t, onEdit: () => setEditing(t) }
  return (
    <main className={`screen list-screen fab-${look.size}`}>
      <header className="top">
        <button className="back" onClick={() => go('#/')}><Icon d={I.back} size={22} />Lists</button>
        <span className="top-right">
          <button className="avatars-btn" aria-label="Sharing" onClick={() => setShare(true)}>
            {members.map(m => <Avatar key={m.user_id} p={s.profiles[m.user_id]} />)}
            <span className="avatar add"><Icon d={I.plus} size={14} width={2.4} /></span>
          </button>
          <button className="icon-btn" aria-label="List options" onClick={() => setMenu(true)}><Icon d={I.more} size={22} width={3} /></button>
        </span>
      </header>
      <h1>{list.name}</h1>
      <div className="chips-row">
        <div className="chips" role="group" aria-label="Show">
          {(['all', 'pink', 'blue'] as Filter[]).map(f => (
            <button key={f} className={`chip ${f} ${filter === f ? 'on' : ''}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
              <span className="dot" />{f === 'all' ? 'All' : f === 'pink' ? 'Pink' : 'Blue'}
            </button>
          ))}
          <OverdueChip on={onlyOverdue} onClick={() => setOnlyOverdue(!onlyOverdue)} />
        </div>
        {selecting
          ? <button className="text-btn select-btn" onClick={stopSelect}>Done</button>
          : all.length > 0 && <button className="text-btn muted select-btn" onClick={startSelect}><Icon d={I.select} size={18} />Select</button>}
      </div>
      <div className="tasks">
        <ul>{open.map(t => <TaskRow key={t.id} {...rowProps(t)} />)}</ul>
        {open.length === 0 && <p className="note">{onlyOverdue ? `Nothing overdue${filter === 'all' ? '' : ` for ${filter}`}.` : filter === 'all' ? 'Nothing to do. Add something below.' : `No ${filter} jobs right now.`}</p>}
        {done.length > 0 && (
          <button className="text-btn muted" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
            {showDone ? 'Hide completed' : 'Show completed'} ({done.length})
          </button>
        )}
        {showDone && <ul>{done.map(t => <TaskRow key={t.id} {...rowProps(t)} />)}</ul>}
      </div>
      {selecting ? (
        <BulkBar picked={picked} allPicked={visible.length > 0 && picked.length === visible.length}
          onAll={() => setSelected(new Set(picked.length === visible.length ? [] : visible.map(t => t.id)))} />
      ) : (
        <>
          <form className={`add-bar ${filter} ${adding ? 'open' : ''}`} onSubmit={add} aria-hidden={!adding}>
            <input ref={input} aria-label="New task" placeholder={filter === 'all' ? 'Add a task' : `Add a ${filter} job`} value={draft} tabIndex={adding ? 0 : -1}
              onChange={e => setDraft(e.target.value)} onKeyDown={e => e.key === 'Escape' && closeAdd()}
              onBlur={() => !draft.trim() && setAdding(false)} enterKeyHint="done" />
            <button className="add-btn" aria-label="Save task" tabIndex={adding ? 0 : -1}><Icon d={I.check} width={2.6} /></button>
          </form>
          {!adding && <AddButton look={look} tint={addTint(look, filter, store.me()?.colour)} onClick={openAdd} />}
        </>
      )}
      {editing && <TaskSheet t={s.tasks[editing.id] ?? editing} onClose={() => setEditing(null)} />}
      {share && <ShareSheet list={list} onClose={() => setShare(false)} />}
      {menu && <ListMenu list={list} isOwner={isOwner} onClose={() => setMenu(false)} />}
    </main>
  )
}

function TaskRow({ t, onEdit, listName, selected, onSelect }: { t: Task; onEdit: () => void; listName?: string; selected?: boolean; onSelect?: () => void }) {
  const due = dueInfo(t.due)
  const overdue = !t.done && !!due?.overdue
  if (onSelect) {
    return (
      <li className={`task selecting ${t.done ? 'done' : ''} ${selected ? 'picked' : ''} ${overdue ? 'overdue' : ''}`}>
        <button className="select-row" role="checkbox" aria-checked={!!selected} onClick={onSelect}>
          <span className="pick-box">{selected && <Icon d={I.check} size={13} width={3.2} />}</span>
          <span className="task-text">
            {t.text}
            {listName && <span className="task-list">{listName}</span>}
          </span>
          {due && !t.done && <span className={`due ${due.late ? 'late' : ''} ${due.overdue ? 'overdue' : ''}`}>{due.label}</span>}
          <span className="who-btn" title={whoName(t.who)}><span className={`who ${t.who ?? 'none'}`} /></span>
        </button>
      </li>
    )
  }
  return (
    <li className={`task ${t.done ? 'done' : ''} ${overdue ? 'overdue' : ''}`}>
      <button className="check-btn" aria-label={t.done ? `Mark "${t.text}" not done` : `Complete "${t.text}"`} onClick={() => store.toggleTask(t)}>
        <span className={`check ${t.who ?? 'none'}`}>{t.done && <Icon d={I.check} size={13} width={3.2} />}</span>
      </button>
      <button className="task-text" onClick={onEdit}>
        {t.text}
        {listName && <span className="task-list">{listName}</span>}
      </button>
      {due && !t.done && <span className={`due ${due.late ? 'late' : ''} ${due.overdue ? 'overdue' : ''}`}>{due.label}</span>}
      {!t.done && (
        <button className="who-btn" aria-label={`${whoName(t.who)}. Tap to change`} title={whoName(t.who)}
          onClick={() => store.updateTask(t.id, { who: NEXT[t.who ?? 'none'] })}>
          <span className={`who ${t.who ?? 'none'}`} />
        </button>
      )}
    </li>
  )
}

/** Bottom bar shown while selecting tasks: set colour or due date on all of them at once. */
function BulkBar({ picked, allPicked, onAll }: { picked: Task[]; allPicked: boolean; onAll: () => void }) {
  const ids = picked.map(t => t.id)
  const none = ids.length === 0
  const sameWho = picked.length > 0 && picked.every(t => t.who === picked[0].who) ? picked[0].who : undefined
  const sameDue = picked.length > 0 && picked.every(t => t.due === picked[0].due) ? picked[0].due : undefined
  return (
    <div className="bulk-bar" role="region" aria-label="Edit selected tasks">
      <div className="bulk-head">
        <span className="bulk-count" aria-live="polite">{none ? 'Tap tasks to select them' : `${ids.length} selected`}</span>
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
          <input type="date" disabled={none} aria-label="Due date for selected tasks" value={sameDue ?? ''}
            onChange={e => { if (e.target.value) store.updateTasks(ids, { due: e.target.value }) }} />
        </label>
        <button type="button" className="text-btn muted" disabled={none || picked.every(t => !t.due)} onClick={() => store.updateTasks(ids, { due: null })}>Clear date</button>
      </span>
    </div>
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
  const mine = Object.values(s.tasks).filter(t => (colour === 'all' || t.who === colour) && s.lists[t.list_id])
  const open = mine.filter(t => !t.done && (!overdue || isOverdue(t))).sort(sortOpen)
  // Completed jobs are never overdue, so the Overdue view has no completed section.
  const done = overdue ? [] : mine.filter(t => t.done).sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? ''))
  const listCount = new Set(open.map(t => t.list_id)).size
  const row = (t: Task) => <TaskRow key={t.id} t={t} listName={s.lists[t.list_id]?.name} onEdit={() => setEditing(t)} />
  const what = overdue ? (colour === 'all' ? 'overdue jobs' : `overdue ${colour} jobs`) : colour === 'all' ? 'jobs' : `${colour} jobs`
  return (
    <main className="screen list-screen jobs-screen">
      <header className="top">
        <button className="back" onClick={() => go('#/')}><Icon d={I.back} size={22} />Lists</button>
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
      {editing && <TaskSheet t={s.tasks[editing.id] ?? editing} onClose={() => setEditing(null)} />}
    </main>
  )
}

function TaskSheet({ t, onClose }: { t: Task; onClose: () => void }) {
  const [text, setText] = useState(t.text)
  const save = () => { if (text.trim() && text.trim() !== t.text) store.updateTask(t.id, { text: text.trim() }) }
  const close = () => { save(); onClose() }
  return (
    <Sheet title="Task" onClose={close}>
      <form className="stack" onSubmit={e => { e.preventDefault(); close() }}>
        <label className="field">Task<input value={text} maxLength={500} onChange={e => setText(e.target.value)} /></label>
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
        <button className="primary">Done</button>
        <button type="button" className="text-btn danger" onClick={() => { store.deleteTask(t.id); onClose() }}>Delete task</button>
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
  const [name, setName] = useState(list.name)
  const [confirm, setConfirm] = useState(false)
  return (
    <Sheet title="List options" onClose={onClose}>
      <form className="stack" onSubmit={e => { e.preventDefault(); if (name.trim()) store.renameList(list.id, name.trim()); onClose() }}>
        <label className="field">Name<input value={name} maxLength={80} onChange={e => setName(e.target.value)} /></label>
        <button className="primary">Save</button>
      </form>
      {confirm ? (
        <div className="stack">
          <p className="note">{isOwner ? 'Delete this list and all its tasks for everyone?' : 'Leave this list? You can rejoin with a new invite.'}</p>
          <button className="primary danger" onClick={() => { if (isOwner) { store.deleteList(list.id) } else { store.leaveList(list.id) } onClose(); go('#/') }}>
            {isOwner ? 'Delete list' : 'Leave list'}
          </button>
        </div>
      ) : (
        <button className="text-btn danger" onClick={() => setConfirm(true)}>{isOwner ? 'Delete list…' : 'Leave list…'}</button>
      )}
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

export default function App() {
  const s = useStore()
  const hash = useHash()
  const joinCode = hash.match(/^#\/join\/([A-Za-z0-9]+)/)?.[1]
  const listId = hash.match(/^#\/list\/([\w-]+)/)?.[1]
  const jobsRoute = hash.match(/^#\/jobs\/(all|pink|blue)(\/overdue)?$/)
  const jobs = jobsRoute?.[1] as Filter | undefined
  const me = store.me()
  let body: ReactNode
  if (!s.ready && !s.userId) body = <main className="screen center"><Wordmark /></main>
  else if (!s.userId) body = <AuthScreen />
  else if (!me) body = (
    <main className="screen center">
      <Wordmark />
      <h1>Welcome</h1>
      <p className="note">Pick your colour. Jobs tagged with it are yours.</p>
      <ProfileForm me={null} />
    </main>
  )
  else if (joinCode) body = <><ListsScreen /><JoinSheet initial={joinCode} onClose={() => go('#/')} /></>
  else if (listId) body = <ListScreen id={listId} />
  else if (jobs) body = <JobsScreen colour={jobs} overdue={!!jobsRoute?.[2]} />
  else body = <ListsScreen />
  return <>{body}<StatusBar /></>
}
