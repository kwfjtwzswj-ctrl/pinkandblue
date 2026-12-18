export type Colour = 'pink' | 'blue'
export type Who = Colour | null

export interface Profile {
  id: string; name: string; colour: Colour
  /** This person's own order for their lists (list ids, top first). Missing until list-order.sql has been run. */
  list_order?: string[] | null
  /** The list this person's quick add on the Lists screen goes to. Missing until list-order.sql has been run. */
  main_list?: string | null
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
}

export type Table = 'profiles' | 'lists' | 'tasks' | 'list_members' | 'hidden_lists'

export type Op =
  | { kind: 'insert'; table: Table; row: Record<string, unknown> }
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
  outbox: Op[]
  online: boolean
  error: string | null
}
