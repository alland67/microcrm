import { screen } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { App } from '../App'
import { ApiError } from '../api/client'
import { aContact, contactsPage } from '../test/msw/fixtures'
import { problemJson } from '../test/msw/problems'
import { recordRequests } from '../test/msw/requests'
import { server } from '../test/msw/server'
import { renderWithProviders } from '../test/renderWithProviders'
import { createQueryClient, refetchUnlessNotFound, shouldRetryQuery } from './queryClient'

function apiError(status: number | null) {
  return new ApiError({ kind: 'unexpected', status })
}

const settle = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function listGets(requests: ReturnType<typeof recordRequests>) {
  return requests.filter((r) => r.method === 'GET' && r.url.pathname === '/api/contacts')
}

describe('shouldRetryQuery', () => {
  it.each([400, 404, 409, 422, 499])('never retries a %i ApiError [AC-061]', (status) => {
    expect(shouldRetryQuery(0, apiError(status))).toBe(false)
  })

  it.each([
    ['an ApiError with status 500', () => apiError(500)],
    ['an ApiError with status 502', () => apiError(502)],
    ['an ApiError with status null', () => apiError(null)],
    ['a TypeError', () => new TypeError('Failed to fetch')],
    ['a plain Error', () => new Error('boom')],
  ])('retries %s once and then stops [AC-061]', (_name, make) => {
    expect(shouldRetryQuery(0, make())).toBe(true)
    expect(shouldRetryQuery(1, make())).toBe(false)
  })
})

describe('refetchUnlessNotFound', () => {
  it('is false for a query whose last error is a 404 ApiError [AC-008] [AC-018]', () => {
    expect(refetchUnlessNotFound({ state: { error: apiError(404) } })).toBe(false)
  })

  it.each([
    ['no error', () => null],
    ['a 400 ApiError', () => apiError(400)],
    ['a 409 ApiError', () => apiError(409)],
    ['a 500 ApiError', () => apiError(500)],
    ['a network-failure ApiError (status null)', () => apiError(null)],
    ['a plain Error', () => new Error('boom')],
  ])('is true for %s [AC-008] [AC-018]', (_name, make) => {
    expect(refetchUnlessNotFound({ state: { error: make() } })).toBe(true)
  })
})

describe('createQueryClient', () => {
  it('uses shouldRetryQuery for queries and TanStack default for mutations [AC-061]', () => {
    const options = createQueryClient().getDefaultOptions()

    expect(options.queries?.retry).toBe(shouldRetryQuery)
    expect(options.mutations?.retry).toBeUndefined()
  })
})

describe('app query configuration in the running app', () => {
  it.each([404, 400])(
    'does not retry a failed list load that answers %i [AC-061]',
    async (status) => {
      const requests = recordRequests()
      server.use(http.get('/api/contacts', () => problemJson(status)))

      renderWithProviders(<App />, { route: '/contacts', queryClient: createQueryClient() })

      expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load contacts.")
      await settle(1500)
      expect(listGets(requests)).toHaveLength(1)
    },
    10_000,
  )

  it('retries once after a 500 and shows the table when the retry succeeds [AC-061]', async () => {
    const requests = recordRequests()
    let calls = 0
    server.use(
      http.get('/api/contacts', () => {
        calls += 1
        return calls === 1 ? problemJson(500) : HttpResponse.json(contactsPage([aContact()]))
      }),
    )

    renderWithProviders(<App />, { route: '/contacts', queryClient: createQueryClient() })

    expect(
      await screen.findByRole('table', { name: 'Contacts' }, { timeout: 3000 }),
    ).toBeInTheDocument()
    expect(listGets(requests)).toHaveLength(2)
  }, 10_000)

  it('retries at most once when every attempt answers 500 [AC-061]', async () => {
    const requests = recordRequests()
    server.use(http.get('/api/contacts', () => problemJson(500)))

    renderWithProviders(<App />, { route: '/contacts', queryClient: createQueryClient() })

    expect(await screen.findByRole('alert', {}, { timeout: 3000 })).toHaveTextContent(
      "Couldn't load contacts.",
    )
    await settle(2500)
    expect(listGets(requests)).toHaveLength(2)
  }, 10_000)
})
