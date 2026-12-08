export type Contact = {
  id: string
  firstName: string
  lastName: string | null
  email: string | null
  phone: string | null
  company: string | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export type PagedResponse<T> = { items: T[]; page: number; pageSize: number; totalCount: number }

export type CreateContactRequest = {
  firstName: string
  lastName: string | null
  email: string | null
  phone: string | null
  company: string | null
  notes: string | null
}

/** PUT replaces all six fields, so the body matches create. */
export type UpdateContactRequest = CreateContactRequest

export type CreateTodoRequest = {
  title: string
  notes: string | null
  dueDate: string | null
  contactId: string
}

export type Todo = {
  id: string
  title: string
  notes: string | null
  contactId: string | null
  dueDate: string | null // 'YYYY-MM-DD', never converted to Date (ADR-0007)
  isDone: boolean
  completedAt: string | null
  createdAt: string
  updatedAt: string
}
