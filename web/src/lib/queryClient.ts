import { QueryClient } from '@tanstack/react-query'
import { ApiError } from '../api/client'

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

export function createQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: shouldRetryQuery } } })
}
