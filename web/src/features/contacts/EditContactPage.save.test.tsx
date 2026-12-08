import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { App } from '../../App'
import type { Contact } from '../../api/types'
import { deferred, type Deferred } from '../../test/deferred'
import { serveContact } from '../../test/msw/contactHandlers'
import { aContact, contactsPage } from '../../test/msw/fixtures'
import { conflictProblem, problemJson, validationProblem } from '../../test/msw/problems'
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

const GONE_MESSAGE = "This contact no longer exists, so your changes can't be saved."
const SAVE_FAILED = "The contact couldn't be saved. Try again."
const DUPLICATE = 'A contact with this email already exists.'
const LAST_LONG = 'Must be 100 characters or fewer.'
const EMAIL_INVALID = 'Must be a valid email address.'

async function save(user: ReturnType<typeof renderEditPage>['user']) {
  await user.click(screen.getByRole('button', { name: 'Save' }))
}

function expectValuesKept(contact: Contact, typed: Partial<Contact> = {}) {
  const expected = { ...contact, ...typed }
  expect(field('First name')).toHaveValue(expected.firstName)
  expect(field('Last name')).toHaveValue(expected.lastName)
  expect(field('Email')).toHaveValue(expected.email)
  expect(field('Phone')).toHaveValue(expected.phone)
  expect(field('Company')).toHaveValue(expected.company)
  expect(field('Notes')).toHaveValue(expected.notes)
}

function expectStillOnEditPage(contact: Contact, getLocation: () => { pathname: string }) {
  expect(getLocation().pathname).toBe(editRoute(contact))
  expect(screen.getByRole('heading', { level: 1, name: 'Edit contact' })).toBeInTheDocument()
}

describe('Edit contact page: server validation errors', () => {
  it('shows each 400 message verbatim under its field and keeps the values [AC-042]', async () => {
    const contact = fullContact()
    const { user, getLocation } = renderEditPage(contact)
    await loaded()
    server.use(
      http.put(`/api/contacts/${contact.id}`, () =>
        validationProblem({ lastName: [LAST_LONG], email: [EMAIL_INVALID] }),
      ),
    )

    await save(user)

    expect(await screen.findByText(LAST_LONG)).toBeInTheDocument()
    expect(field('Last name')).toHaveAccessibleDescription(LAST_LONG)
    expect(field('Last name')).toHaveAttribute('aria-invalid', 'true')
    expect(field('Email')).toHaveAccessibleDescription(EMAIL_INVALID)
    expect(field('Email')).toHaveAttribute('aria-invalid', 'true')
    for (const label of ['First name', 'Phone', 'Company', 'Notes'] as const) {
      expect(field(label)).not.toHaveAttribute('aria-invalid', 'true')
    }
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expectValuesKept(contact)
    expectStillOnEditPage(contact, getLocation)
  })

  it('shows a key that matches no field in an alert, verbatim, and keeps the values [AC-042]', async () => {
    const contact = fullContact()
    const { user, getLocation } = renderEditPage(contact)
    await loaded()
    server.use(
      http.put(`/api/contacts/${contact.id}`, () =>
        validationProblem({ nickname: ['Something odd.'] }),
      ),
    )

    await save(user)

    expect(await screen.findByRole('alert')).toHaveTextContent('Something odd.')
    for (const label of [
      'First name',
      'Last name',
      'Email',
      'Phone',
      'Company',
      'Notes',
    ] as const) {
      expect(field(label)).not.toHaveAttribute('aria-invalid', 'true')
    }
    expectValuesKept(contact)
    expectStillOnEditPage(contact, getLocation)
  })

  it("removes only the edited field's server error when it is edited [AC-042]", async () => {
    const contact = fullContact()
    const { user } = renderEditPage(contact)
    await loaded()
    server.use(
      http.put(`/api/contacts/${contact.id}`, () =>
        validationProblem({ lastName: [LAST_LONG], email: [EMAIL_INVALID] }),
      ),
    )
    await save(user)
    await screen.findByText(LAST_LONG)

    await user.type(field('Last name'), 'x')

    expect(screen.queryByText(LAST_LONG)).not.toBeInTheDocument()
    expect(field('Last name')).not.toHaveAttribute('aria-invalid', 'true')
    expect(field('Email')).toHaveAttribute('aria-invalid', 'true')
    expect(field('Email')).toHaveAccessibleDescription(EMAIL_INVALID)
  })
})

describe('Edit contact page: duplicate email', () => {
  it('shows the duplicate message under Email, focuses Email and keeps the values [AC-043]', async () => {
    const contact = fullContact()
    const { user, getLocation } = renderEditPage(contact)
    await loaded()
    server.use(http.put(`/api/contacts/${contact.id}`, () => conflictProblem()))

    await save(user)

    expect(await screen.findByText(DUPLICATE)).toBeInTheDocument()
    expect(field('Email')).toHaveAccessibleDescription(DUPLICATE)
    expect(field('Email')).toHaveAttribute('aria-invalid', 'true')
    await waitFor(() => {
      expect(field('Email')).toHaveFocus()
    })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expectValuesKept(contact)
    expectStillOnEditPage(contact, getLocation)
  })
})

describe('Edit contact page: the contact was deleted', () => {
  it('shows the contact-gone alert with a Go to contacts link and keeps the values [AC-044]', async () => {
    const contact = fullContact()
    const { user, getLocation } = renderEditPage(contact)
    await loaded()
    server.use(http.put(`/api/contacts/${contact.id}`, () => problemJson(404)))
    await replace(user, 'Company', 'Difference Engines Ltd')

    await save(user)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(GONE_MESSAGE)
    expect(within(alert).getByRole('link', { name: 'Go to contacts' })).toHaveAttribute(
      'href',
      '/contacts',
    )
    for (const label of [
      'First name',
      'Last name',
      'Email',
      'Phone',
      'Company',
      'Notes',
    ] as const) {
      expect(field(label)).not.toHaveAttribute('aria-invalid', 'true')
    }
    expect(document.body).not.toHaveTextContent('Problem 404')
    expectValuesKept(contact, { company: 'Difference Engines Ltd' })
    expectStillOnEditPage(contact, getLocation)
  })
})

describe('Edit contact page: unexpected failures', () => {
  it.each([
    ['a 500', () => problemJson(500)],
    ['a network error', () => HttpResponse.error()],
    ['a 400 without errors', () => problemJson(400)],
  ])(
    'shows the save-failed alert for %s, keeps the values and re-enables Save [AC-045]',
    async (_label, respond) => {
      const contact = fullContact()
      const { user, getLocation } = renderEditPage(contact)
      await loaded()
      server.use(http.put(`/api/contacts/${contact.id}`, respond))
      await replace(user, 'Company', 'Difference Engines Ltd')

      await save(user)

      expect(await screen.findByRole('alert')).toHaveTextContent(SAVE_FAILED)
      expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
      expect(screen.queryByRole('link', { name: 'Go to contacts' })).not.toBeInTheDocument()
      expectValuesKept(contact, { company: 'Difference Engines Ltd' })
      expectStillOnEditPage(contact, getLocation)
    },
  )
})

describe('Edit contact page: resubmitting after a failure', () => {
  it('clears the duplicate message while the second attempt is held, then shows only the new error [AC-046]', async () => {
    const contact = fullContact()
    const { user, requests } = renderEditPage(contact)
    await loaded()
    const gate = deferred()
    let calls = 0
    server.use(
      http.put(`/api/contacts/${contact.id}`, async () => {
        calls += 1
        if (calls === 1) return conflictProblem()
        await gate.promise
        return validationProblem({ phone: ['Must be 50 characters or fewer.'] })
      }),
    )
    await save(user)
    await screen.findByText(DUPLICATE)

    await save(user)

    await screen.findByRole('button', { name: 'Saving…' })
    expect(screen.queryByText(DUPLICATE)).not.toBeInTheDocument()
    expect(field('Email')).not.toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    gate.resolve()

    expect(await screen.findByText('Must be 50 characters or fewer.')).toBeInTheDocument()
    expect(field('Phone')).toHaveAttribute('aria-invalid', 'true')
    expect(field('Email')).not.toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByText(DUPLICATE)).not.toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(puts(requests)).toHaveLength(2)
  })

  it('shows no alert and the detail page with the updated notice when a retry succeeds after a 404 [AC-046]', async () => {
    const contact = fullContact()
    const { user, getLocation } = renderEditPage(contact)
    await loaded()
    let calls = 0
    server.use(
      http.put(`/api/contacts/${contact.id}`, async ({ request }) => {
        calls += 1
        if (calls === 1) return problemJson(404)
        const body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({ ...contact, ...body })
      }),
    )
    await save(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(GONE_MESSAGE)

    await save(user)

    await waitFor(() => {
      expect(getLocation().pathname).toBe(`/contacts/${contact.id}`)
    })
    expect(
      await within(screen.getByRole('status', { name: 'Notifications' })).findByText(
        'Contact "Ada Lovelace" updated.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(GONE_MESSAGE)).not.toBeInTheDocument()
  })

  it.each([
    ['a 500', () => problemJson(500), SAVE_FAILED],
    ['a 404', () => problemJson(404), GONE_MESSAGE],
  ])(
    'clears the old alert after %s when a resubmit is blocked by a client rule, and sends no PUT [AC-046]',
    async (_label, respond, message) => {
      const contact = fullContact()
      const { user, requests } = renderEditPage(contact)
      await loaded()
      server.use(http.put(`/api/contacts/${contact.id}`, respond))
      await save(user)
      expect(await screen.findByRole('alert')).toHaveTextContent(message)
      expect(puts(requests)).toHaveLength(1)

      await user.clear(field('First name'))
      await save(user)

      expect(await screen.findByText('Required.')).toBeInTheDocument()
      expect(field('First name')).toHaveAttribute('aria-invalid', 'true')
      expect(screen.queryByText(message)).not.toBeInTheDocument()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      await settle()
      expect(puts(requests)).toHaveLength(1)
    },
  )
})
