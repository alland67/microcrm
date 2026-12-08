import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query'
import { apiGet, apiPost, isNotFound } from '../../api/client'
import { refetchUnlessNotFound } from '../../lib/queryClient'
import type { CreateTodoRequest, PagedResponse, Todo } from '../../api/types'

export const CONTACT_TODOS_PAGE_SIZE = 100

export const todoKeys = {
  all: ['todos'] as const,
  byContact: (contactId: string) => ['todos', 'contact', contactId] as const,
}

export function useContactTodos(
  contactId: string,
  { enabled }: { enabled: boolean },
): UseQueryResult<PagedResponse<Todo>, Error> {
  return useQuery<PagedResponse<Todo>, Error>({
    enabled,
    queryKey: todoKeys.byContact(contactId),
    refetchOnWindowFocus: refetchUnlessNotFound,
    refetchOnReconnect: refetchUnlessNotFound,
    queryFn: ({ signal }) =>
      apiGet<PagedResponse<Todo>>(
        `/api/contacts/${encodeURIComponent(contactId)}/todos?page=1&pageSize=${CONTACT_TODOS_PAGE_SIZE}`,
        { signal },
      ),
  })
}

export function useCreateTodo(
  contactId: string,
): UseMutationResult<Todo, Error, CreateTodoRequest> {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (request: CreateTodoRequest) => apiPost<Todo>('/api/todos', request),
    // The route id, not the response's contactId, so the key matches useContactTodos.
    // Not awaited: a hung reload must not keep the form in "Adding…" after the to-do was created.
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: todoKeys.byContact(contactId) })
    },
  })
}

export type SetTodoDoneOutcome = {
  onStart: () => void
  onSuccess: () => void
  onFailure: (gone: boolean) => void
}

export function useSetTodoDone(
  contactId: string,
  todoId: string,
  { onStart, onSuccess, onFailure }: SetTodoDoneOutcome,
): UseMutationResult<Todo, Error, boolean> {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (done: boolean) =>
      apiPost<Todo>(
        `/api/todos/${encodeURIComponent(todoId)}/${done ? 'complete' : 'reopen'}`,
        undefined,
      ),
    onMutate: onStart,
    // Update from the response (no optimistic change, no refetch). Keyed by the route id.
    onSuccess: (updated) => {
      queryClient.setQueryData<PagedResponse<Todo>>(
        todoKeys.byContact(contactId),
        (page) =>
          page && {
            ...page,
            items: page.items.map((todo) => (todo.id === updated.id ? updated : todo)),
          },
      )
      // A refetch started before the tick may answer with the old list; restart it.
      const queryKey = todoKeys.byContact(contactId)
      if (queryClient.isFetching({ queryKey })) void queryClient.invalidateQueries({ queryKey })
      onSuccess()
    },
    // A 404 means the to-do is gone: reload the list (not awaited) so it drops out.
    onError: (error) => {
      const gone = isNotFound(error)
      if (gone) void queryClient.invalidateQueries({ queryKey: todoKeys.byContact(contactId) })
      onFailure(gone)
    },
  })
}
