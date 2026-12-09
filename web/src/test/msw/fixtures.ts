import type { Contact, PagedResponse, Todo } from '../../api/types'

let nextId = 0

/** A contact with a unique id and realistic values. Override any field. */
export function aContact(overrides: Partial<Contact> = {}): Contact {
  nextId += 1
  const id = `00000000-0000-7000-8000-${String(nextId).padStart(12, '0')}`
  return {
    id,
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: `contact${nextId}@example.com`,
    phone: '+44 20 7946 0000',
    company: 'Analytical Engines Ltd',
    notes: null,
    createdAt: '2026-01-01T09:00:00+00:00',
    updatedAt: '2026-01-01T09:00:00+00:00',
    ...overrides,
  }
}

/** A list response. `totalCount` defaults to the number of items. */
export function contactsPage(
  items: Contact[],
  options: { page?: number; pageSize?: number; totalCount?: number } = {},
): PagedResponse<Contact> {
  const { page = 1, pageSize = 20, totalCount = items.length } = options
  return { items, page, pageSize, totalCount }
}

let nextTodoId = 0

/** A to-do with a unique id: open, no due date, no contact, no notes. Override any field. */
export function aTodo(overrides: Partial<Todo> = {}): Todo {
  nextTodoId += 1
  const id = `00000000-0000-7000-9000-${String(nextTodoId).padStart(12, '0')}`
  return {
    id,
    title: `To-do ${nextTodoId}`,
    notes: null,
    contactId: null,
    dueDate: null,
    isDone: false,
    completedAt: null,
    createdAt: '2026-01-01T09:00:00+00:00',
    updatedAt: '2026-01-01T09:00:00+00:00',
    ...overrides,
  }
}

/** A to-dos page. `totalCount` defaults to the number of items; pageSize defaults to 100. */
export function todosPage(
  items: Todo[],
  options: { page?: number; pageSize?: number; totalCount?: number } = {},
): PagedResponse<Todo> {
  const { page = 1, pageSize = 100, totalCount = items.length } = options
  return { items, page, pageSize, totalCount }
}
