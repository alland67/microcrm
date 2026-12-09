import { act, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { focusManager, onlineManager } from '@tanstack/react-query'
import { describe, expect, it, onTestFinished } from 'vitest'
import { App } from '../../App'
import { deferred } from '../../test/deferred'
import { serveContact } from '../../test/msw/contactHandlers'
import { aContact, contactsPage } from '../../test/msw/fixtures'
import { problemJson } from '../../test/msw/problems'
import { recordRequests } from '../../test/msw/requests'
import { server } from '../../test/msw/server'
import { renderWithProviders } from '../../test/renderWithProviders'

const NOT_SET_FIELDS = { lastName: null, email: null, phone: null, company: null, notes: null }

describe('ContactDetailPage', () => {
  it('opens /contacts/{id} directly with one GET and shows the display name as the heading [AC-002]', async () => {
    const contact = aContact({ firstName: 'Ada', lastName: 'Lovelace' })
    serveContact(contact)
    const requests = recordRequests()

    renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' }),
    ).toBeInTheDocument()
    const gets = requests.filter(
      (r) => r.method === 'GET' && r.url.pathname === `/api/contacts/${contact.id}`,
    )
    expect(gets).toHaveLength(1)
  })

  it('shows a loading status and no details, to-dos, Edit or Delete while the request is held [AC-006]', async () => {
    const contact = aContact({ firstName: 'Ada', lastName: 'Lovelace' })
    const gate = deferred()
    server.use(
      http.get(`/api/contacts/${contact.id}`, async () => {
        await gate.promise
        return HttpResponse.json(contact)
      }),
    )

    renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    const loading = await within(screen.getByRole('main')).findByRole('status')
    expect(loading).toHaveTextContent('Loading contact…')
    expect(screen.queryByRole('heading', { name: 'Ada Lovelace' })).not.toBeInTheDocument()
    expect(screen.queryByText('First name')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'To-dos' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete contact' })).not.toBeInTheDocument()

    gate.resolve()
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' }),
    ).toBeInTheDocument()
  })

  it('shows the six labelled fields in order, each followed by its value [AC-007]', async () => {
    const contact = aContact({
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@example.com',
      phone: '+44 20 7946 0000',
      company: 'Analytical Engines Ltd',
      notes: 'Met at the conference',
    })
    serveContact(contact)

    renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' })
    const terms = screen.getAllByRole('term')
    expect(terms.map((t) => t.textContent)).toEqual([
      'First name',
      'Last name',
      'Email',
      'Phone',
      'Company',
      'Notes',
    ])
    const definitions = screen.getAllByRole('definition')
    expect(definitions.map((d) => d.textContent)).toEqual([
      'Ada',
      'Lovelace',
      'ada@example.com',
      '+44 20 7946 0000',
      'Analytical Engines Ltd',
      'Met at the conference',
    ])
  })

  it('shows Not set for each null field and names a first-name-only contact by first name [AC-007]', async () => {
    const contact = aContact({ firstName: 'Ada', ...NOT_SET_FIELDS })
    serveContact(contact)

    renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    expect(await screen.findByRole('heading', { level: 1, name: 'Ada' })).toBeInTheDocument()
    const definitions = screen.getAllByRole('definition')
    expect(definitions.map((d) => d.textContent)).toEqual([
      'Ada',
      'Not set',
      'Not set',
      'Not set',
      'Not set',
      'Not set',
    ])
  })

  it('keeps the line break in Notes [AC-007]', async () => {
    const contact = aContact({ notes: 'Line one\nLine two' })
    serveContact(contact)

    renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    await screen.findByRole('heading', { level: 1 })
    const notesTerm = screen.getByText('Notes', { selector: 'dt' })
    const notesValue = notesTerm.nextElementSibling
    expect(notesValue).not.toBeNull()
    expect(notesValue?.textContent).toBe('Line one\nLine two')
  })

  it('shows an Edit link to /contacts/{id}/edit and a Delete contact button [AC-011]', async () => {
    const contact = aContact()
    serveContact(contact)

    renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    const edit = await screen.findByRole('link', { name: 'Edit' })
    expect(edit).toHaveAttribute('href', `/contacts/${contact.id}/edit`)
    expect(screen.getByRole('button', { name: 'Delete contact' })).toBeInTheDocument()
  })

  it('keeps an id that needs encoding encoded in the request path [AC-002]', async () => {
    const contact = aContact({ firstName: 'Ada', lastName: 'Lovelace' })
    server.use(http.get('/api/contacts/:id', () => HttpResponse.json(contact)))
    const requests = recordRequests()

    renderWithProviders(<App />, { route: '/contacts/a%3Fb' })

    await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' })
    const gets = requests.filter(
      (r) => r.method === 'GET' && r.url.pathname === '/api/contacts/a%3Fb',
    )
    expect(gets).toHaveLength(1)
    expect(gets[0].url.pathname).toBe('/api/contacts/a%3Fb')
    expect(gets[0].url.search).toBe('')
  })

  it('shows Contact not found with a link to the list after a 404, and nothing else [AC-008]', async () => {
    const id = aContact().id
    server.use(http.get(`/api/contacts/${id}`, () => problemJson(404)))
    const requests = recordRequests()

    renderWithProviders(<App />, { route: `/contacts/${id}` })

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Contact not found' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to contacts' })).toHaveAttribute(
      'href',
      '/contacts',
    )
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'To-dos' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete contact' })).not.toBeInTheDocument()
    expect(requests.some((r) => r.url.pathname.endsWith('/todos'))).toBe(false)
  })

  it.each(['focus', 'reconnect'] as const)(
    'keeps Contact not found, and sends no new GET, after a %s event [AC-008]',
    async (event) => {
      onTestFinished(() => {
        focusManager.setFocused(undefined)
        onlineManager.setOnline(true)
      })
      const id = aContact().id
      const gate = deferred()
      onTestFinished(() => gate.resolve())
      let calls = 0
      server.use(
        http.get(`/api/contacts/${id}`, async () => {
          calls += 1
          if (calls === 1) return problemJson(404)
          await gate.promise
          return HttpResponse.json(aContact({ id }))
        }),
      )
      const requests = recordRequests()

      renderWithProviders(<App />, { route: `/contacts/${id}` })
      await screen.findByRole('heading', { level: 1, name: 'Contact not found' })

      await act(async () => {
        if (event === 'focus') {
          focusManager.setFocused(true)
        } else {
          onlineManager.setOnline(false)
          onlineManager.setOnline(true)
        }
      })
      await act(() => new Promise((r) => setTimeout(r, 0)))

      expect(
        screen.getByRole('heading', { level: 1, name: 'Contact not found' }),
      ).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Go to contacts' })).toBeInTheDocument()
      expect(within(screen.getByRole('main')).queryByRole('status')).not.toBeInTheDocument()
      expect(screen.queryByText('Loading contact…')).not.toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Delete contact' })).not.toBeInTheDocument()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      const gets = requests.filter(
        (r) => r.method === 'GET' && r.url.pathname === `/api/contacts/${id}`,
      )
      expect(gets).toHaveLength(1)
    },
  )

  it.each(['focus', 'reconnect'] as const)(
    'still refetches after a %s event when the last error was a 500, and shows the contact [AC-008] [AC-009]',
    async (event) => {
      onTestFinished(() => {
        focusManager.setFocused(undefined)
        onlineManager.setOnline(true)
      })
      const contact = aContact({ firstName: 'Ada', lastName: 'Lovelace' })
      let calls = 0
      server.use(
        http.get(`/api/contacts/${contact.id}`, () => {
          calls += 1
          return calls === 1 ? problemJson(500) : HttpResponse.json(contact)
        }),
      )
      const requests = recordRequests()

      renderWithProviders(<App />, { route: `/contacts/${contact.id}` })
      expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load this contact.")

      await act(async () => {
        if (event === 'focus') {
          focusManager.setFocused(true)
        } else {
          onlineManager.setOnline(false)
          onlineManager.setOnline(true)
        }
      })

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' }),
      ).toBeInTheDocument()
      const gets = requests.filter(
        (r) => r.method === 'GET' && r.url.pathname === `/api/contacts/${contact.id}`,
      )
      expect(gets).toHaveLength(2)
    },
  )

  it('shows the same Contact not found state for an id that is not a GUID [AC-008]', async () => {
    server.use(http.get('/api/contacts/not-a-guid', () => problemJson(404)))
    const requests = recordRequests()

    renderWithProviders(<App />, { route: '/contacts/not-a-guid' })

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Contact not found' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to contacts' })).toHaveAttribute(
      'href',
      '/contacts',
    )
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'To-dos' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete contact' })).not.toBeInTheDocument()
    expect(requests.some((r) => r.url.pathname.endsWith('/todos'))).toBe(false)
  })

  it('shows an alert with Try again and no contact or To-dos after a 500 [AC-009]', async () => {
    const contact = aContact({ firstName: 'Ada', lastName: 'Lovelace' })
    server.use(http.get(`/api/contacts/${contact.id}`, () => problemJson(500)))

    renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("Couldn't load this contact.")
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'To-dos' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete contact' })).not.toBeInTheDocument()
  })

  it('shows the same alert and Try again after a network error [AC-009]', async () => {
    const contact = aContact({ firstName: 'Ada', lastName: 'Lovelace' })
    server.use(http.get(`/api/contacts/${contact.id}`, () => HttpResponse.error()))

    renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("Couldn't load this contact.")
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'To-dos' })).not.toBeInTheDocument()
  })

  it('repeats the request on Try again, shows loading with no alert, then the contact [AC-010]', async () => {
    const contact = aContact({ firstName: 'Ada', lastName: 'Lovelace' })
    const gate = deferred()
    let calls = 0
    server.use(
      http.get(`/api/contacts/${contact.id}`, async () => {
        calls += 1
        if (calls === 1) return problemJson(500)
        await gate.promise
        return HttpResponse.json(contact)
      }),
    )
    const requests = recordRequests()

    const { user } = renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    await screen.findByRole('alert')
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    const loading = await within(screen.getByRole('main')).findByRole('status')
    expect(loading).toHaveTextContent('Loading contact…')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    gate.resolve()
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    const gets = requests.filter(
      (r) => r.method === 'GET' && r.url.pathname === `/api/contacts/${contact.id}`,
    )
    expect(gets).toHaveLength(2)
  })

  it('shows the error alert in place of a loaded contact when a refetch fails [AC-009]', async () => {
    const contact = aContact({ firstName: 'Ada', lastName: 'Lovelace' })
    serveContact(contact)

    const { queryClient } = renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' })
    server.use(http.get(`/api/contacts/${contact.id}`, () => problemJson(500)))
    await act(() => queryClient.invalidateQueries({ queryKey: ['contacts', 'detail', contact.id] }))

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load this contact.")
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Ada Lovelace' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete contact' })).not.toBeInTheDocument()
  })

  it('opens the detail page from a list name and Back restores the search and page [AC-003]', async () => {
    const contact = aContact({ firstName: 'Ada', lastName: 'Lovelace' })
    server.use(
      http.get('/api/contacts', () =>
        HttpResponse.json(contactsPage([contact], { page: 2, totalCount: 45 })),
      ),
    )
    serveContact(contact)

    const { user, getLocation, goBack } = renderWithProviders(<App />, {
      route: '/contacts?search=ada&page=2',
    })

    await user.click(await screen.findByRole('link', { name: 'Ada Lovelace' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' }),
    ).toBeInTheDocument()
    expect(getLocation().pathname).toBe(`/contacts/${contact.id}`)

    await goBack()

    expect(await screen.findByRole('table', { name: 'Contacts' })).toBeInTheDocument()
    expect(getLocation().pathname).toBe('/contacts')
    expect(getLocation().search).toBe('?search=ada&page=2')
    expect(screen.getByRole('searchbox', { name: 'Search contacts' })).toHaveValue('ada')
    expect(
      within(screen.getByRole('navigation', { name: 'Pagination' })).getByText('Page 2 of 3'),
    ).toBeInTheDocument()
  })
})
