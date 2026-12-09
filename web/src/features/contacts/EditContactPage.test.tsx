import { act, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { App } from '../../App'
import type { Contact } from '../../api/types'
import { deferred } from '../../test/deferred'
import { serveContact } from '../../test/msw/contactHandlers'
import { aContact } from '../../test/msw/fixtures'
import { problemJson } from '../../test/msw/problems'
import { recordRequests } from '../../test/msw/requests'
import { server } from '../../test/msw/server'
import { renderWithProviders } from '../../test/renderWithProviders'

const REQUIRED = 'Required.'
const INVALID_EMAIL = 'Must be a valid email address.'
const tooLong = (max: number) => `Must be ${max} characters or fewer.`

const LABELS = ['First name', 'Last name', 'Email', 'Phone', 'Company', 'Notes'] as const
type Label = (typeof LABELS)[number]

function field(label: Label) {
  return screen.getByRole('textbox', { name: label })
}

function editRoute(contact: Contact) {
  return `/contacts/${contact.id}/edit`
}

function puts(requests: ReturnType<typeof recordRequests>) {
  return requests.filter((r) => r.method === 'PUT')
}

function contactGets(requests: ReturnType<typeof recordRequests>, contact: Contact) {
  return requests.filter(
    (r) => r.method === 'GET' && r.url.pathname === `/api/contacts/${contact.id}`,
  )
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

function renderEditPage(contact: Contact) {
  // To-dos are served for the detail page that Cancel navigates to.
  serveContact(contact, { todos: [] })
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

describe('Edit contact page: the prefilled form', () => {
  it('shows the Edit contact heading, six prefilled fields, required First name, Save and Cancel when opened directly [AC-037]', async () => {
    const contact = fullContact()
    renderEditPage(contact)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Edit contact' }),
    ).toBeInTheDocument()
    expect(field('First name')).toHaveValue('Ada')
    expect(field('Last name')).toHaveValue('Lovelace')
    expect(field('Email')).toHaveValue('ada@example.com')
    expect(field('Phone')).toHaveValue('+44 20 7946 0000')
    expect(field('Company')).toHaveValue('Analytical Engines Ltd')
    expect(field('Notes')).toHaveValue('Met at the conference')
    expect(field('First name')).toBeRequired()
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cancel' })).toBeInTheDocument()
  })

  it('shows null fields as empty inputs [AC-037]', async () => {
    const contact = aContact({
      firstName: 'Ada',
      lastName: null,
      email: null,
      phone: null,
      company: null,
      notes: null,
    })
    renderEditPage(contact)

    await screen.findByRole('heading', { level: 1, name: 'Edit contact' })
    expect(field('First name')).toHaveValue('Ada')
    for (const label of LABELS.filter((l) => l !== 'First name')) {
      expect(field(label)).toHaveValue('')
    }
  })

  it('opens the same prefilled form when Edit is clicked on the detail page [AC-037]', async () => {
    const contact = fullContact({ company: null })
    serveContact(contact, { todos: [] })

    const { user, getLocation } = renderWithProviders(<App />, {
      route: `/contacts/${contact.id}`,
    })
    await user.click(await screen.findByRole('link', { name: 'Edit' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Edit contact' }),
    ).toBeInTheDocument()
    expect(getLocation().pathname).toBe(editRoute(contact))
    expect(field('First name')).toHaveValue('Ada')
    expect(field('Last name')).toHaveValue('Lovelace')
    expect(field('Email')).toHaveValue('ada@example.com')
    expect(field('Company')).toHaveValue('')
    expect(field('Notes')).toHaveValue('Met at the conference')
    expect(field('First name')).toBeRequired()
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cancel' })).toBeInTheDocument()
  })

  it('renders Email as a type="email" input that is still a textbox named Email [AC-054]', async () => {
    renderEditPage(fullContact())

    await screen.findByRole('heading', { level: 1, name: 'Edit contact' })
    expect(screen.getByRole('textbox', { name: 'Email' })).toHaveAttribute('type', 'email')
  })
})

describe('Edit contact page: load states', () => {
  it('shows Loading contact… in main and no form while the GET is held [AC-038]', async () => {
    const contact = fullContact()
    const gate = deferred()
    server.use(
      http.get(`/api/contacts/${contact.id}`, async () => {
        await gate.promise
        return HttpResponse.json(contact)
      }),
    )

    renderWithProviders(<App />, { route: editRoute(contact) })

    const loading = await within(screen.getByRole('main')).findByRole('status')
    expect(loading).toHaveTextContent('Loading contact…')
    expect(screen.queryByRole('heading', { name: 'Edit contact' })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()

    gate.resolve()
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Edit contact' }),
    ).toBeInTheDocument()
  })

  it('shows Contact not found with a link to the list and no form after a 404 [AC-038]', async () => {
    const contact = fullContact()
    server.use(http.get(`/api/contacts/${contact.id}`, () => problemJson(404)))

    renderWithProviders(<App />, { route: editRoute(contact) })

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Contact not found' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to contacts' })).toHaveAttribute(
      'href',
      '/contacts',
    )
    expect(screen.queryByRole('heading', { name: 'Edit contact' })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows Contact not found and no form for an id that is not a GUID [AC-038]', async () => {
    server.use(http.get('/api/contacts/not-a-guid', () => problemJson(404)))

    renderWithProviders(<App />, { route: '/contacts/not-a-guid/edit' })

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Contact not found' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Edit contact' })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })

  it('shows the alert with Try again and no form after a 500, then the form after Try again [AC-038]', async () => {
    const contact = fullContact()
    let calls = 0
    server.use(
      http.get(`/api/contacts/${contact.id}`, () => {
        calls += 1
        return calls === 1 ? problemJson(500) : HttpResponse.json(contact)
      }),
    )

    const { user } = renderWithProviders(<App />, { route: editRoute(contact) })

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("Couldn't load this contact.")
    expect(screen.queryByRole('heading', { name: 'Edit contact' })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Edit contact' }),
    ).toBeInTheDocument()
    expect(field('First name')).toHaveValue('Ada')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('Edit contact page: client rules', () => {
  it('shows Required. with focus on First name when it is cleared, and sends no PUT [AC-039]', async () => {
    const { user, requests } = renderEditPage(fullContact())
    await screen.findByRole('heading', { level: 1, name: 'Edit contact' })

    await user.clear(field('First name'))
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText(REQUIRED)).toBeInTheDocument()
    expect(field('First name')).toHaveAccessibleDescription(REQUIRED)
    expect(field('First name')).toHaveAttribute('aria-invalid', 'true')
    await waitFor(() => {
      expect(field('First name')).toHaveFocus()
    })
    expect(puts(requests)).toHaveLength(0)
  })

  it('shows the 100-character message with focus on Last name for 101 characters, and sends no PUT [AC-039]', async () => {
    const { user, requests } = renderEditPage(fullContact())
    await screen.findByRole('heading', { level: 1, name: 'Edit contact' })

    await replace(user, 'Last name', 'x'.repeat(101))
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText(tooLong(100))).toBeInTheDocument()
    expect(field('Last name')).toHaveAccessibleDescription(tooLong(100))
    expect(field('Last name')).toHaveAttribute('aria-invalid', 'true')
    expect(field('First name')).not.toHaveAttribute('aria-invalid', 'true')
    await waitFor(() => {
      expect(field('Last name')).toHaveFocus()
    })
    expect(puts(requests)).toHaveLength(0)
  })

  it('shows the invalid-email message with focus on Email for ada@, and sends no PUT [AC-039]', async () => {
    const { user, requests } = renderEditPage(fullContact())
    await screen.findByRole('heading', { level: 1, name: 'Edit contact' })

    await replace(user, 'Email', 'ada@')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByText(INVALID_EMAIL)).toBeInTheDocument()
    expect(field('Email')).toHaveAccessibleDescription(INVALID_EMAIL)
    expect(field('Email')).toHaveAttribute('aria-invalid', 'true')
    await waitFor(() => {
      expect(field('Email')).toHaveFocus()
    })
    expect(puts(requests)).toHaveLength(0)
  })
})

describe('Edit contact page: background refetch', () => {
  it('keeps what the owner typed when the contact is fetched again with other values [AC-049]', async () => {
    const contact = fullContact()
    const changed = { ...contact, firstName: 'Grace', lastName: 'Hopper', company: 'Navy' }
    let served: Contact = contact
    server.use(http.get(`/api/contacts/${contact.id}`, () => HttpResponse.json(served)))
    const requests = recordRequests()
    const { user, queryClient } = renderWithProviders(<App />, { route: editRoute(contact) })
    await screen.findByRole('heading', { level: 1, name: 'Edit contact' })
    expect(contactGets(requests, contact)).toHaveLength(1)
    await replace(user, 'First name', 'Augusta')

    served = changed
    await act(() => queryClient.invalidateQueries({ queryKey: ['contacts'] }))

    await waitFor(() => {
      expect(contactGets(requests, contact)).toHaveLength(2)
    })
    expect(screen.getByRole('heading', { level: 1, name: 'Edit contact' })).toBeInTheDocument()
    expect(field('First name')).toHaveValue('Augusta')
    expect(field('Last name')).toHaveValue('Lovelace')
    expect(field('Email')).toHaveValue('ada@example.com')
    expect(field('Phone')).toHaveValue('+44 20 7946 0000')
    expect(field('Company')).toHaveValue('Analytical Engines Ltd')
    expect(field('Notes')).toHaveValue('Met at the conference')
  })

  it.each([
    ['500', 500],
    ['404', 404],
  ])(
    'keeps the form and typed values, with no alert or not-found state, when the refetch fails with %s [AC-049]',
    async (_label, status) => {
      const contact = fullContact()
      let fail = false
      server.use(
        http.get(`/api/contacts/${contact.id}`, () =>
          fail ? problemJson(status) : HttpResponse.json(contact),
        ),
      )
      const requests = recordRequests()
      const { user, queryClient } = renderWithProviders(<App />, { route: editRoute(contact) })
      await screen.findByRole('heading', { level: 1, name: 'Edit contact' })
      expect(contactGets(requests, contact)).toHaveLength(1)
      await replace(user, 'First name', 'Augusta')

      fail = true
      await act(() => queryClient.invalidateQueries({ queryKey: ['contacts'] }))

      await waitFor(() => {
        expect(contactGets(requests, contact)).toHaveLength(2)
      })
      expect(screen.getByRole('heading', { level: 1, name: 'Edit contact' })).toBeInTheDocument()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: 'Contact not found' })).not.toBeInTheDocument()
      expect(field('First name')).toHaveValue('Augusta')
      expect(field('Last name')).toHaveValue('Lovelace')
      expect(field('Email')).toHaveValue('ada@example.com')
      expect(field('Phone')).toHaveValue('+44 20 7946 0000')
      expect(field('Company')).toHaveValue('Analytical Engines Ltd')
      expect(field('Notes')).toHaveValue('Met at the conference')
    },
  )
})

describe('Edit contact page: Cancel', () => {
  it('goes to the contact detail page with no PUT when the form is unchanged [AC-050]', async () => {
    const contact = fullContact()
    const { user, requests, getLocation } = renderEditPage(contact)
    await screen.findByRole('heading', { level: 1, name: 'Edit contact' })

    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute(
      'href',
      `/contacts/${contact.id}`,
    )
    await user.click(screen.getByRole('link', { name: 'Cancel' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' }),
    ).toBeInTheDocument()
    expect(getLocation().pathname).toBe(`/contacts/${contact.id}`)
    expect(puts(requests)).toHaveLength(0)
  })

  it('goes to the contact detail page with no PUT after the fields were edited [AC-050]', async () => {
    const contact = fullContact()
    const { user, requests, getLocation } = renderEditPage(contact)
    await screen.findByRole('heading', { level: 1, name: 'Edit contact' })
    await replace(user, 'First name', 'Augusta')
    await replace(user, 'Email', 'x@')

    await user.click(screen.getByRole('link', { name: 'Cancel' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' }),
    ).toBeInTheDocument()
    expect(getLocation().pathname).toBe(`/contacts/${contact.id}`)
    expect(puts(requests)).toHaveLength(0)
  })
})
