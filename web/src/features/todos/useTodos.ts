import { useQuery } from '@tanstack/react-query'
import type { UseQueryResult } from '@tanstack/react-query'
import { apiGet } from '../../api/client'
import type { PagedResponse, Todo } from '../../api/types'

export const CONTACT_TODOS_PAGE_SIZE = 100

export const todoKeys = {
  all: ['todos'] as const,
  byContact: (contactId: string) => ['todos', 'contact', contactId] as const,
}

export function useContactTodos(
  contactId: string,
  { enabled }: { enabled: boolean },
): UseQueryResult<PagedResponse<Todo>, Error> {
  return useQuery({
    enabled,
    queryKey: todoKeys.byContact(contactId),
    queryFn: ({ signal }) =>
      apiGet<PagedResponse<Todo>>(
        `/api/contacts/${encodeURIComponent(contactId)}/todos?page=1&pageSize=${CONTACT_TODOS_PAGE_SIZE}`,
        { signal },
      ),
  })
}
