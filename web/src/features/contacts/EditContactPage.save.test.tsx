import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { App } from '../../App'
import type { Contact } from '../../api/types'
import { deferred, type Deferred } from '../../test/deferred'
import { serveContact } from '../../test/msw/contactHandlers'
import { aContact, contactsPage } from '../../test/msw/fixtures'
import { recordRequests } from '../../test/msw/requests'
import { server } from '../../test/msw/server'
import { renderWithProviders } from '../../test/renderWithProviders'

type Label = 'First name' | 'Last name' | 'Email' | 'Phone' | 'Company' | 'Notes'

function field(label: Label) {
  return screen.getByRole('textbox', { name: label })
}

function editRoute(contact: Contact) {
  return `/contacts/${contact.id}/edit`
}

function fullContact(overrides: Partial<Contact> = {}) {
  return aContact({
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: 'ada@example.com',
    phone: '+44 20 7946 0000',
    company: 'Analytical Engines Ltd',
    notes: 'Met at the conference',
    ...overrides,
  })
}

function puts(requests: ReturnType<typeof recordRequests>) {
  return requests.filter((r) => r.method === 'PUT')
}

function listGets(requests: ReturnType<typeof recordRequests>) {
  return requests.filter((r) => r.method === 'GET' && r.url.pathname === '/api/contacts')
}

async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 30))
}

/**
 * Serves `PUT /api/contacts/{id}`: 200 with the contact merged with the posted body (and
 * `overrides`). When `gate` is given, the response is held until the test resolves it.
 */
function servePut(
  contact: Contact,
  options: { gate?: Deferred<void>; overrides?: Partial<Contact> } = {},
) {
  server.use(
    http.put(`/api/contacts/${contact.id}`, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>
      if (options.gate) await options.gate.promise
      return HttpResponse.json({ ...contact, ...body, ...options.overrides })
    }),
  )
}

/** Renders the edit page directly. Serves the contact, its to-dos (for the detail page) and the PUT. */
function renderEditPage(contact: Contact, options: Parameters<typeof servePut>[1] = {}) {
  serveContact(contact, { todos: [] })
  servePut(contact, options)
  const requests = recordRequests()
  const view = renderWithProviders(<App />, { route: editRoute(contact) })
  return { ...view, requests }
}

async function replace(
  user: ReturnType<typeof renderEditPage>['user'],
  label: Label,
  value: string,
) {
  await user.clear(field(label))
  await user.click(field(label))
  await user.paste(value)
}

async function loaded() {
  await screen.findByRole('heading', { level: 1, name: 'Edit contact' })
}

describe('Edit contact page: sending a valid form', () => {
  it('sends one PUT with all six fields trimmed and a cleared Company as null [AC-040]', async () => {
    const contact = fullContact()
    const { user, requests, getLocation } = renderEditPage(contact)
    await loaded()

    await replace(user, 'Last name', '  Byron ')
    await user.clear(field('Company'))
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(puts(requests)).toHaveLength(1)
    })
    await waitFor(() => {
      expect(puts(requests)[0]?.body).toBeDefined()
    })
    expect(puts(requests)[0]?.url.pathname).toBe(`/api/contacts/${contact.id}`)
    expect(puts(requests)[0]?.body).toEqual({
      firstName: 'Ada',
      lastName: 'Byron',
      email: 'ada@example.com',
      phone: '+44 20 7946 0000',
      company: null,
      notes: 'Met at the conference',
    })
    await waitFor(() => {
      expect(getLocation().pathname).toBe(`/contacts/${contact.id}`)
    })
    expect(puts(requests)).toHaveLength(1)
  })

  it('still sends one PUT with the loaded values when nothing was changed [AC-040]', async () => {
    const contact = fullContact({ company: null })
    const { user, requests } = renderEditPage(contact)
    await loaded()

    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(puts(requests)).toHaveLength(1)
    })
    await waitFor(() => {
      expect(puts(requests)[0]?.body).toBeDefined()
    })
    expect(puts(requests)[0]?.body).toEqual({
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'ada@example.com',
      phone: '+44 20 7946 0000',
      company: null,
      notes: 'Met at the conference',
    })
    await settle()
    expect(puts(requests)).toHaveLength(1)
  })
})

describe('Edit contact page: while the PUT is in progress', () => {
  it('shows a disabled Saving… button and sends no second PUT on a second click or Enter [AC-041]', async () => {
    const contact = fullContact()
    const gate = deferred()
    const { user, requests } = renderEditPage(contact, { gate })
    await loaded()

    await user.click(screen.getByRole('button', { name: 'Save' }))
    const saving = await screen.findByRole('button', { name: 'Saving…' })
    expect(saving).toBeDisabled()

    await user.click(saving)
    await user.click(field('First name'))
    await user.keyboard('{Enter}')
    await settle()

    expect(puts(requests)).toHaveLength(1)
    gate.resolve()
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Edit contact' })).not.toBeInTheDocument()
    })
    expect(puts(requests)).toHaveLength(1)
  })

  it('shows Cancel as aria-disabled and stays on the edit page when it is clicked [AC-051]', async () => {
    const contact = fullContact()
    const gate = deferred()
    const { user, getLocation } = renderEditPage(contact, { gate })
    await loaded()

    await user.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByRole('button', { name: 'Saving…' })

    const cancel = screen.getByRole('link', { name: 'Cancel' })
    expect(cancel).toHaveAttribute('aria-disabled', 'true')
    await user.click(cancel)
    await settle()

    expect(getLocation().pathname).toBe(editRoute(contact))
    expect(screen.getByRole('heading', { level: 1, name: 'Edit contact' })).toBeInTheDocument()
    gate.resolve()
    await waitFor(() => {
      expect(getLocation().pathname).toBe(`/contacts/${contact.id}`)
    })
  })
})

describe('Edit contact page: after a successful save', () => {
  it('replaces the edit page with the detail page, announced and showing the saved values at once [AC-047]', async () => {
    const contact = fullContact()
    const followUp = deferred()
    let current = contact
    let saved = false
    let followUpServed = false
    serveContact(contact, { todos: [] })
    server.use(
      // After the PUT, the detail page's own GET is held, so nothing but the PUT response can
      // supply the new name.
      http.get(`/api/contacts/${contact.id}`, async () => {
        if (saved) {
          await followUp.promise
          followUpServed = true
        }
        return HttpResponse.json(current)
      }),
      http.put(`/api/contacts/${contact.id}`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>
        current = { ...contact, ...body, firstName: 'Augusta' }
        saved = true
        return HttpResponse.json(current)
      }),
    )
    const { user, getLocation, goBack } = renderWithProviders(<App />, {
      route: `/contacts/${contact.id}`,
    })
    await user.click(await screen.findByRole('link', { name: 'Edit' }))
    await loaded()

    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Augusta Lovelace' }),
    ).toBeInTheDocument()
    expect(getLocation().pathname).toBe(`/contacts/${contact.id}`)
    expect(
      await within(screen.getByRole('status', { name: 'Notifications' })).findByText(
        'Contact "Augusta Lovelace" updated.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Edit contact' })).not.toBeInTheDocument()

    followUp.resolve()
    await waitFor(() => {
      expect(followUpServed).toBe(true)
    })
    await settle()
    expect(screen.getByRole('heading', { level: 1, name: 'Augusta Lovelace' })).toBeInTheDocument()

    await goBack()

    expect(getLocation().pathname).toBe(`/contacts/${contact.id}`)
    expect(screen.queryByRole('heading', { name: 'Edit contact' })).not.toBeInTheDocument()
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Augusta Lovelace' }),
    ).toBeInTheDocument()
  })

  it('fetches the contacts list again after a save, showing loading rather than a stale table [AC-048]', async () => {
    const ada = fullContact()
    const second = deferred()
    let calls = 0
    serveContact(ada, { todos: [] })
    servePut(ada)
    server.use(
      http.get('/api/contacts', async () => {
        calls += 1
        if (calls === 1) return HttpResponse.json(contactsPage([ada]))
        await second.promise
        return HttpResponse.json(contactsPage([ada]))
      }),
    )
    const requests = recordRequests()
    const { user, getLocation } = renderWithProviders(<App />, { route: '/contacts' })

    await user.click(await screen.findByRole('link', { name: 'Ada Lovelace' }))
    await user.click(await screen.findByRole('link', { name: 'Edit' }))
    await loaded()
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => {
      expect(getLocation().pathname).toBe(`/contacts/${ada.id}`)
    })
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Contacts' }))

    expect(await screen.findByText('Loading contacts…')).toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByRole('status')).toHaveTextContent(
      'Loading contacts…',
    )
    expect(screen.queryByRole('table')).not.toBeInTheDocument()

    second.resolve()

    expect(await screen.findByRole('table', { name: 'Contacts' })).toBeInTheDocument()
    expect(listGets(requests)).toHaveLength(2)
  })
})
