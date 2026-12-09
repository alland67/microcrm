import { http, HttpResponse } from 'msw'
import type { Contact, Todo } from '../../api/types'
import { todosPage } from './fixtures'
import { server } from './server'

/**
 * Registers `GET /api/contacts/{contact.id}` for this test and, when `todos` is given, the
 * contact's to-dos (all in one page, echoing the requested page and pageSize).
 */
export function serveContact(contact: Contact, options: { todos?: Todo[] } = {}): void {
  server.use(http.get(`/api/contacts/${contact.id}`, () => HttpResponse.json(contact)))
  if (options.todos) {
    const items = options.todos
    server.use(
      http.get(`/api/contacts/${contact.id}/todos`, ({ request }) => {
        const url = new URL(request.url)
        const page = Number(url.searchParams.get('page') ?? '1')
        const pageSize = Number(url.searchParams.get('pageSize') ?? '100')
        return HttpResponse.json(todosPage(items, { page, pageSize }))
      }),
    )
  }
}
