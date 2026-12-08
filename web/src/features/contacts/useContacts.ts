import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { UseMutationResult, UseQueryResult } from '@tanstack/react-query'
import { apiDelete, apiGet, apiPost, apiPut, isNotFound } from '../../api/client'
import type {
  Contact,
  CreateContactRequest,
  PagedResponse,
  UpdateContactRequest,
} from '../../api/types'
import { refetchUnlessNotFound } from '../../lib/queryClient'
import { todoKeys } from '../todos/useTodos'

export const CONTACTS_PAGE_SIZE = 20

export type ContactListParams = { page: number; search: string | null }

export const contactKeys = {
  all: ['contacts'] as const,
  lists: () => ['contacts', 'list'] as const,
  list: (params: ContactListParams) => ['contacts', 'list', params] as const,
  detail: (id: string) => ['contacts', 'detail', id] as const,
}

export function useContactsList(
  params: ContactListParams,
  { enabled = true }: { enabled?: boolean } = {},
): UseQueryResult<PagedResponse<Contact>, Error> {
  return useQuery({
    enabled,
    queryKey: contactKeys.list(params),
    queryFn: ({ signal }) => {
      const query = new URLSearchParams({
        page: String(params.page),
        pageSize: String(CONTACTS_PAGE_SIZE),
      })
      if (params.search !== null) query.set('search', params.search)
      return apiGet<PagedResponse<Contact>>(`/api/contacts?${query.toString()}`, { signal })
    },
  })
}

export function useContact(id: string): UseQueryResult<Contact, Error> {
  return useQuery<Contact, Error>({
    queryKey: contactKeys.detail(id),
    refetchOnWindowFocus: refetchUnlessNotFound,
    refetchOnReconnect: refetchUnlessNotFound,
    queryFn: ({ signal }) => apiGet<Contact>(`/api/contacts/${encodeURIComponent(id)}`, { signal }),
  })
}

export function useCreateContact(): UseMutationResult<Contact, Error, CreateContactRequest> {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (request: CreateContactRequest) => apiPost<Contact>('/api/contacts', request),
    // Remove rather than invalidate, so the list mounts loading and never shows a pre-create cache.
    onSuccess: () => queryClient.removeQueries({ queryKey: contactKeys.all }),
  })
}

export function useUpdateContact(
  id: string,
): UseMutationResult<Contact, Error, UpdateContactRequest> {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (request: UpdateContactRequest) =>
      apiPut<Contact>(`/api/contacts/${encodeURIComponent(id)}`, request),
    onSuccess: (updated) => {
      // Detail shows the saved contact at once; lists are removed so they mount loading, never stale.
      queryClient.setQueryData(contactKeys.detail(id), updated)
      queryClient.removeQueries({ queryKey: contactKeys.lists() })
    },
  })
}

/**
 * Deletes a contact; a 404 means it is already gone, which is the outcome the owner wanted.
 * On success `onDeleted` runs first (it navigates away), then the contact's queries are removed in
 * the same synchronous callback, so the deleted contact is never fetched again.
 */
export function useDeleteContact(
  id: string,
  onDeleted: () => void,
): UseMutationResult<void, Error, void> {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      try {
        await apiDelete(`/api/contacts/${encodeURIComponent(id)}`)
      } catch (error) {
        if (!isNotFound(error)) throw error
      }
    },
    onSuccess: () => {
      onDeleted()
      // Whole families, not just this id's keys: the route's id may differ in case from the API's.
      queryClient.removeQueries({ queryKey: contactKeys.all })
      queryClient.removeQueries({ queryKey: todoKeys.all })
    },
  })
}
