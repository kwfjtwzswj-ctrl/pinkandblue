export type Colour = 'pink' | 'blue'
export type Who = Colour | null

export interface Profile { id: string; name: string; colour: Colour }
export interface List { id: string; name: string; owner: string; created_at: string }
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

export type Table = 'profiles' | 'lists' | 'tasks' | 'list_members'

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
  outbox: Op[]
  online: boolean
  error: string | null
}
