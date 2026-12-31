export type Colour = 'pink' | 'blue'
export type Who = Colour | null

export interface Profile {
  id: string; name: string; colour: Colour
  /** This person's own order for their lists (list ids, top first). Missing until list-order.sql has been run. */
  list_order?: string[] | null
  /** The list this person's quick add on the Lists screen goes to. Missing until list-order.sql has been run. */
  main_list?: string | null
  /** Keep My Day past 1am. Missing until notes-my-day.sql has been run. */
  my_day_rollover?: boolean
}
/** How one person arranges their lists: their own order and their main list. */
export interface ListPrefs { order: string[]; main: string | null }
export interface List {
  id: string; name: string; owner: string; created_at: string
  /** When it was archived (for everyone on the list). Null or missing = not archived. */
  archived_at?: string | null
  /** Locked lists can't be changed by anyone until their creator unlocks them. */
  locked?: boolean
  /** The jobs' order on this list (task ids, top first), shared by everyone on it. Missing until task-order.sql has been run. */
  task_order?: string[] | null
}
export interface Member { list_id: string; user_id: string }
export interface Task {
  id: string
  list_id: string
  text: string
  who: Who
  due: string | null
  done: boolean
  done_at: string | null
  created_by: string
  created_at: string
  /** Missing until notes-my-day.sql has been run. */
  notes?: string | null
  /** Repeating jobs only (see repeat.ts). Missing until repeating-jobs.sql has been run, null on ordinary jobs. */
  repeat_every?: number | null
  repeat_unit?: RepeatUnit | null
  /** Count the next date from the due date, or from the day it was ticked. */
  repeat_from?: RepeatFrom | null
  /** The day of the month it's meant for, so the 31st survives shorter months. */
  repeat_day?: number | null
}
export type RepeatUnit = 'day' | 'week' | 'month' | 'year'
export type RepeatFrom = 'due' | 'done'
/** What the repeating job form fills in. */
export type RepeatFields = Pick<Task, 'list_id' | 'text' | 'who'> & { notes: string; due: string; repeat_every: number; repeat_unit: RepeatUnit; repeat_from: RepeatFrom }
/** One job in this person's own My Day. */
export interface MyDayEntry {
  user_id: string; task_id: string
  /** The My Day it was added for, yyyy-mm-dd (see myDayDate). */
  day: string
  /** Its place in the top 3, or null. */
  top: number | null
}

export type Table = 'profiles' | 'lists' | 'tasks' | 'list_members' | 'hidden_lists' | 'my_day'

export type Op =
  | { kind: 'insert'; table: Table; row: Record<string, unknown> }
  /** Insert, or replace the row that's already there. Only used for my_day. */
  | { kind: 'upsert'; table: 'my_day'; row: MyDayEntry }
  | { kind: 'update'; table: Table; id: string; patch: Record<string, unknown> }
  | { kind: 'delete'; table: Table; match: Record<string, string> }

export interface State {
  ready: boolean
  userId: string | null
  email: string | null
  profiles: Record<string, Profile>
  lists: Record<string, List>
  members: Member[]
  tasks: Record<string, Task>
  /** Ids of lists this person has hidden from their own view. */
  hidden: string[]
  /** Lists deleted on this device but still inside their undo time: list id -> when the delete goes through (ms). */
  pendingDeletes: Record<string, number>
  /** Jobs deleted on this device but still inside their undo time: task id -> when the delete goes through (ms). */
  pendingTaskDeletes: Record<string, number>
  /** List order and main list kept on this device, used until list-order.sql has been run. */
  localPrefs: ListPrefs
  /** Job order per list kept on this device (list id -> task ids), used until task-order.sql has been run. */
  localTaskOrder: Record<string, string[]>
  /** This person's My Day, including days that have passed but aren't tidied away yet. */
  myDay: MyDayEntry[]
  /** Does the database have the my_day table and the notes column (notes-my-day.sql)? If not, both stay on this device. */
  myDayOnServer: boolean
  notesOnServer: boolean
  /** Does the database have the repeat columns (repeating-jobs.sql)? Until then the Repeating jobs list isn't shown. */
  repeatsOnServer: boolean
  /** Notes (job id -> text) and My Day rollover kept on this device until then. */
  localNotes: Record<string, string>
  localRollover: boolean
  /** When this device last changed each list or its jobs (list id -> time). See lastUpdated in store.ts. */
  touched: Record<string, string>
  outbox: Op[]
  online: boolean
  error: string | null
}
