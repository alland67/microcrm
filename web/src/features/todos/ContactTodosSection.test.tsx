import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, onTestFinished } from 'vitest'
import { App } from '../../App'
import { serveContact } from '../../test/msw/contactHandlers'
import { aContact, aTodo, todosPage } from '../../test/msw/fixtures'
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
})
