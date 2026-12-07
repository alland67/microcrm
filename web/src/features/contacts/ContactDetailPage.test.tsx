import { screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { App } from '../../App'
import { deferred } from '../../test/deferred'
import { serveContact } from '../../test/msw/contactHandlers'
import { aContact } from '../../test/msw/fixtures'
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
})
