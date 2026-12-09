import { QueryClient } from '@tanstack/react-query'
import { ApiError, isNotFound } from '../api/client'

export const MAX_QUERY_RETRIES = 1

/** Client errors (4xx) are final; anything else is retried up to MAX_QUERY_RETRIES times. */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (
    error instanceof ApiError &&
    error.status !== null &&
    error.status >= 400 &&
    error.status <= 499
  ) {
    return false
  }
  return failureCount < MAX_QUERY_RETRIES
}

/** A 404 is final: focus and reconnect refetches must not re-ask for something that is gone. */
export function refetchUnlessNotFound(query: { state: { error: unknown } }): boolean {
  return !isNotFound(query.state.error)
}

export function createQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: shouldRetryQuery } } })
}
