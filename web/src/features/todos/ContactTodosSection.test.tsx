import { act, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { focusManager, onlineManager } from '@tanstack/react-query'
import { describe, expect, it, onTestFinished } from 'vitest'
import { App } from '../../App'
import { serveContact } from '../../test/msw/contactHandlers'
import { deferred } from '../../test/deferred'
import { aContact, aTodo, todosPage } from '../../test/msw/fixtures'
import { problemJson } from '../../test/msw/problems'
import { recordRequests } from '../../test/msw/requests'
import { server } from '../../test/msw/server'
import { renderWithProviders } from '../../test/renderWithProviders'

// The web tsconfig has no Node types (and @types/node would be a new dependency), so declare the one global used.
declare const process: { env: Record<string, string | undefined> }

describe('ContactTodosSection', () => {
  it('shows a To-dos heading and sends one to-dos GET with page=1, pageSize=100 and no status [AC-012]', async () => {
    const contact = aContact()
    serveContact(contact, { todos: [aTodo({ title: 'Call back' })] })
    const requests = recordRequests()

    renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    expect(await screen.findByRole('heading', { level: 2, name: 'To-dos' })).toBeInTheDocument()
    // The heading renders before the to-dos query is enabled; wait for the loaded list before counting requests.
    expect(await screen.findByText('1 to-do')).toBeInTheDocument()
    const gets = requests.filter(
      (r) => r.method === 'GET' && r.url.pathname === `/api/contacts/${contact.id}/todos`,
    )
    expect(gets).toHaveLength(1)
    expect(gets[0].url.searchParams.get('page')).toBe('1')
    expect(gets[0].url.searchParams.get('pageSize')).toBe('100')
    expect(gets[0].url.searchParams.has('status')).toBe(false)
  })

  it('lists to-dos in the order returned with checkboxes named by title and due text [AC-013]', async () => {
    const contact = aContact()
    serveContact(contact, {
      todos: [
        aTodo({ title: 'Zebra', dueDate: '2026-03-01' }),
        aTodo({ title: 'Send invoice', isDone: true, dueDate: null }),
        aTodo({ title: 'Call back', dueDate: null }),
      ],
    })

    renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    const list = await screen.findByRole('list', { name: 'To-dos' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(within(items[0]).getByRole('checkbox', { name: 'Zebra' })).not.toBeChecked()
    expect(within(items[1]).getByRole('checkbox', { name: 'Send invoice' })).toBeChecked()
    expect(within(items[2]).getByRole('checkbox', { name: 'Call back' })).not.toBeChecked()
    expect(within(items[0]).getByText('Due 2026-03-01')).toBeInTheDocument()
    expect(within(items[1]).queryByText(/Due/)).not.toBeInTheDocument()
    expect(within(items[2]).queryByText(/Due/)).not.toBeInTheDocument()
  })

  it('shows 3 to-dos for three items [AC-014]', async () => {
    const contact = aContact()
    serveContact(contact, { todos: [aTodo(), aTodo(), aTodo()] })

    renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    expect(await screen.findByText('3 to-dos')).toBeInTheDocument()
  })

  it('shows 1 to-do for one item [AC-014]', async () => {
    const contact = aContact()
    serveContact(contact, { todos: [aTodo()] })

    renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    expect(await screen.findByText('1 to-do')).toBeInTheDocument()
  })

  it('shows Showing 2 of 150 to-dos. when the total exceeds the items returned [AC-014]', async () => {
    const contact = aContact()
    serveContact(contact)
    server.use(
      http.get(`/api/contacts/${contact.id}/todos`, () =>
        HttpResponse.json(todosPage([aTodo(), aTodo()], { totalCount: 150 })),
      ),
    )

    renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    expect(await screen.findByText('Showing 2 of 150 to-dos.')).toBeInTheDocument()
    expect(screen.queryByText('2 to-dos')).not.toBeInTheDocument()
  })

  it.each(['Pacific/Pago_Pago', 'Pacific/Kiritimati'])(
    'shows the due date strings unchanged under TZ %s [AC-019]',
    async (zone) => {
      const original = process.env.TZ
      onTestFinished(() => {
        if (original === undefined) delete process.env.TZ
        else process.env.TZ = original
      })
      process.env.TZ = zone
      // This guard relies on Vitest's default `forks` pool: a runtime TZ change has no effect in
      // worker threads or vmThreads. Fail loudly if the zone did not take effect.
      expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone)
      const contact = aContact()
      serveContact(contact, {
        todos: [
          aTodo({ title: 'March', dueDate: '2026-03-01' }),
          aTodo({ title: 'New Year eve', dueDate: '2026-12-31' }),
        ],
      })

      renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

      expect(await screen.findByText('Due 2026-03-01')).toBeInTheDocument()
      expect(screen.getByText('Due 2026-12-31')).toBeInTheDocument()
    },
  )

  it('shows Loading to-dos… as a status in main while the to-dos GET is held, with the contact still shown [AC-015]', async () => {
    const contact = aContact({ firstName: 'Ada', lastName: 'Lovelace' })
    const gate = deferred()
    serveContact(contact)
    server.use(
      http.get(`/api/contacts/${contact.id}/todos`, async () => {
        await gate.promise
        return HttpResponse.json(todosPage([aTodo({ title: 'Call back' })]))
      }),
    )

    renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    // The contact loads first (its own status), so wait for the to-dos text before taking the status.
    await within(screen.getByRole('main')).findByText('Loading to-dos…')
    expect(within(screen.getByRole('main')).getByRole('status')).toHaveTextContent(
      'Loading to-dos…',
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Ada Lovelace' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Edit' })).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'To-dos' })).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    gate.resolve()
    expect(await screen.findByRole('checkbox', { name: 'Call back' })).toBeInTheDocument()
    expect(screen.queryByText('Loading to-dos…')).not.toBeInTheDocument()
  })

  it('shows No to-dos for this contact yet. with no list and no count for an empty page [AC-016]', async () => {
    const contact = aContact()
    serveContact(contact, { todos: [] })

    renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    expect(await screen.findByText('No to-dos for this contact yet.')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'To-dos' })).not.toBeInTheDocument()
    expect(screen.queryByText(/\d+ to-dos?\b/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Showing \d+ of \d+/)).not.toBeInTheDocument()
    expect(screen.queryByText('Loading to-dos…')).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it.each([
    ['a 500 problem', () => problemJson(500)],
    ['a network error', () => HttpResponse.error()],
  ])(
    'shows the to-dos alert with Try again and keeps the contact after %s [AC-017]',
    async (_label, failure) => {
      const contact = aContact({ firstName: 'Ada', lastName: 'Lovelace' })
      serveContact(contact)
      server.use(http.get(`/api/contacts/${contact.id}/todos`, () => failure()))

      renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent("Couldn't load to-dos.")
      expect(within(alert).getByRole('button', { name: 'Try again' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { level: 1, name: 'Ada Lovelace' })).toBeInTheDocument()
      expect(screen.queryByRole('list', { name: 'To-dos' })).not.toBeInTheDocument()
      expect(screen.queryByText('No to-dos for this contact yet.')).not.toBeInTheDocument()
      expect(screen.queryByText('Loading to-dos…')).not.toBeInTheDocument()
    },
  )

  it('repeats the to-dos GET on Try again, shows loading while held, then the items [AC-017]', async () => {
    const contact = aContact({ firstName: 'Ada', lastName: 'Lovelace' })
    const gate = deferred()
    let calls = 0
    serveContact(contact)
    server.use(
      http.get(`/api/contacts/${contact.id}/todos`, async () => {
        calls += 1
        if (calls === 1) return problemJson(500)
        await gate.promise
        return HttpResponse.json(todosPage([aTodo({ title: 'Call back' })]))
      }),
    )
    const requests = recordRequests()

    const { user } = renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    await screen.findByRole('alert')
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    await within(screen.getByRole('main')).findByText('Loading to-dos…')
    expect(within(screen.getByRole('main')).getByRole('status')).toHaveTextContent(
      'Loading to-dos…',
    )
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Ada Lovelace' })).toBeInTheDocument()

    gate.resolve()
    expect(await screen.findByRole('checkbox', { name: 'Call back' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    const gets = requests.filter(
      (r) => r.method === 'GET' && r.url.pathname === `/api/contacts/${contact.id}/todos`,
    )
    expect(gets).toHaveLength(2)
  })

  it('shows the to-dos alert in place of a loaded list when a refetch fails [AC-017]', async () => {
    const contact = aContact({ firstName: 'Ada', lastName: 'Lovelace' })
    serveContact(contact, { todos: [aTodo({ title: 'Call back' })] })

    const { queryClient } = renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    await screen.findByRole('checkbox', { name: 'Call back' })
    server.use(http.get(`/api/contacts/${contact.id}/todos`, () => problemJson(500)))
    await act(() => queryClient.invalidateQueries({ queryKey: ['todos', 'contact', contact.id] }))

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load to-dos.")
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'To-dos' })).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Call back' })).not.toBeInTheDocument()
    expect(screen.queryByText('1 to-do')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Ada Lovelace' })).toBeInTheDocument()
  })

  it('shows loading, not the alert or stale items, on Try again after a refetch failed over loaded items [AC-015] [AC-017]', async () => {
    const contact = aContact({ firstName: 'Ada', lastName: 'Lovelace' })
    const gate = deferred()
    serveContact(contact, { todos: [aTodo({ title: 'Call back' })] })

    const { queryClient, user } = renderWithProviders(<App />, {
      route: `/contacts/${contact.id}`,
    })

    await screen.findByRole('checkbox', { name: 'Call back' })
    server.use(http.get(`/api/contacts/${contact.id}/todos`, () => problemJson(500)))
    await act(() => queryClient.invalidateQueries({ queryKey: ['todos', 'contact', contact.id] }))
    await screen.findByRole('alert')

    server.use(
      http.get(`/api/contacts/${contact.id}/todos`, async () => {
        await gate.promise
        return HttpResponse.json(todosPage([aTodo({ title: 'Call back' })]))
      }),
    )
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    await within(screen.getByRole('main')).findByText('Loading to-dos…')
    expect(within(screen.getByRole('main')).getByRole('status')).toHaveTextContent(
      'Loading to-dos…',
    )
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Call back' })).not.toBeInTheDocument()

    gate.resolve()
    expect(await screen.findByRole('checkbox', { name: 'Call back' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText('Loading to-dos…')).not.toBeInTheDocument()
  })

  it('shows Contact not found, and nothing of the contact, when the to-dos GET is a 404 [AC-018]', async () => {
    const contact = aContact({ firstName: 'Ada', lastName: 'Lovelace' })
    serveContact(contact)
    server.use(http.get(`/api/contacts/${contact.id}/todos`, () => problemJson(404)))

    renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Contact not found' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to contacts' })).toHaveAttribute(
      'href',
      '/contacts',
    )
    expect(screen.queryByRole('heading', { name: 'Ada Lovelace' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'To-dos' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it.each(['focus', 'reconnect'] as const)(
    'keeps Contact not found after a %s event while the to-dos query is a 404 [AC-018]',
    async (event) => {
      onTestFinished(() => {
        focusManager.setFocused(undefined)
        onlineManager.setOnline(true)
      })
      const contact = aContact({ firstName: 'Ada', lastName: 'Lovelace' })
      const contactGate = deferred()
      const todosGate = deferred()
      onTestFinished(() => {
        contactGate.resolve()
        todosGate.resolve()
      })
      let contactCalls = 0
      let todosCalls = 0
      server.use(
        http.get(`/api/contacts/${contact.id}`, async () => {
          contactCalls += 1
          if (contactCalls > 1) await contactGate.promise
          return HttpResponse.json(contact)
        }),
        http.get(`/api/contacts/${contact.id}/todos`, async () => {
          todosCalls += 1
          if (todosCalls === 1) return problemJson(404)
          await todosGate.promise
          return HttpResponse.json(todosPage([aTodo({ title: 'Call back' })]))
        }),
      )
      const requests = recordRequests()
      const contactGets = () =>
        requests.filter(
          (r) => r.method === 'GET' && r.url.pathname === `/api/contacts/${contact.id}`,
        )
      const todosGets = () =>
        requests.filter(
          (r) => r.method === 'GET' && r.url.pathname === `/api/contacts/${contact.id}/todos`,
        )

      renderWithProviders(<App />, { route: `/contacts/${contact.id}` })
      await screen.findByRole('heading', { level: 1, name: 'Contact not found' })

      await act(async () => {
        if (event === 'focus') {
          focusManager.setFocused(true)
        } else {
          onlineManager.setOnline(false)
          onlineManager.setOnline(true)
        }
      })
      // A second contact GET proves the event reached the queries.
      await waitFor(() => expect(contactGets()).toHaveLength(2))
      await act(() => new Promise((r) => setTimeout(r, 0)))

      const expectStillNotFound = () => {
        expect(
          screen.getByRole('heading', { level: 1, name: 'Contact not found' }),
        ).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Go to contacts' })).toBeInTheDocument()
        expect(screen.queryByRole('heading', { name: 'Ada Lovelace' })).not.toBeInTheDocument()
      }
      expectStillNotFound()
      expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Delete contact' })).not.toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'To-dos' })).not.toBeInTheDocument()
      expect(screen.queryByText('Loading to-dos…')).not.toBeInTheDocument()
      expect(todosGets()).toHaveLength(1)

      contactGate.resolve()
      await act(() => new Promise((r) => setTimeout(r, 0)))
      expectStillNotFound()
    },
  )
})
