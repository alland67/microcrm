import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { Todo } from '../../api/types'
import { App } from '../../App'
import { deferred } from '../../test/deferred'
import { serveContact } from '../../test/msw/contactHandlers'
import { aContact, aTodo, todosPage } from '../../test/msw/fixtures'
import { problemJson, validationProblem } from '../../test/msw/problems'
import { recordRequests } from '../../test/msw/requests'
import { server } from '../../test/msw/server'
import { renderWithProviders } from '../../test/renderWithProviders'

const REQUIRED = 'Required.'
const TOO_LONG = 'Must be 200 characters or fewer.'

function posts(requests: ReturnType<typeof recordRequests>) {
  return requests.filter((r) => r.method === 'POST' && r.url.pathname === '/api/todos')
}

/** Renders the detail page for a contact with an empty to-dos list and waits for it to settle. */
async function renderEmptyDetail() {
  const contact = aContact()
  serveContact(contact, { todos: [] })
  const result = renderWithProviders(<App />, { route: `/contacts/${contact.id}` })
  await screen.findByText('No to-dos for this contact yet.')
  return { contact, ...result }
}

function expectFormPresent() {
  const form = screen.getByRole('form', { name: 'Add a to-do' })
  expect(form).toBeInTheDocument()
  const title = screen.getByRole('textbox', { name: 'Title' })
  expect(title).toBeRequired()
  expect(title).not.toHaveAttribute('required')
  expect(title).not.toHaveAttribute('maxlength')
  const due = screen.getByLabelText('Due date')
  expect(due).toHaveAttribute('type', 'date')
  expect(screen.getByRole('button', { name: 'Add to-do' })).toBeInTheDocument()
}

describe('ContactTodosSection: add form presence', () => {
  it('shows the Add a to-do form while the to-dos are loading [AC-020]', async () => {
    const contact = aContact()
    const gate = deferred()
    serveContact(contact)
    server.use(
      http.get(`/api/contacts/${contact.id}/todos`, async () => {
        await gate.promise
        return HttpResponse.json(todosPage([]))
      }),
    )

    renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    await screen.findByText('Loading to-dos…')
    expectFormPresent()
    gate.resolve()
    await screen.findByText('No to-dos for this contact yet.')
  })

  it('shows the Add a to-do form when the to-dos failed to load [AC-020]', async () => {
    const contact = aContact()
    serveContact(contact)
    server.use(http.get(`/api/contacts/${contact.id}/todos`, () => problemJson(500)))

    renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    await screen.findByText("Couldn't load to-dos.")
    expectFormPresent()
  })

  it('shows the Add a to-do form when the contact has no to-dos [AC-020]', async () => {
    await renderEmptyDetail()

    expectFormPresent()
  })

  it('shows the Add a to-do form when the contact has to-dos [AC-020]', async () => {
    const contact = aContact()
    serveContact(contact, { todos: [aTodo({ title: 'Call back' })] })

    renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    await screen.findByText('1 to-do')
    expectFormPresent()
  })
})

describe('ContactTodosSection: add form client validation', () => {
  it.each([
    ['empty', ''],
    ['spaces only', '   '],
  ])(
    "shows Required. as Title's description with aria-invalid and sends no POST for a %s title [AC-021, AC-030]",
    async (_label, text) => {
      const { user } = await renderEmptyDetail()
      const requests = recordRequests()
      const title = screen.getByRole('textbox', { name: 'Title' })
      if (text) await user.type(title, text)

      await user.click(screen.getByRole('button', { name: 'Add to-do' }))

      expect(await screen.findByText(REQUIRED)).toBeInTheDocument()
      expect(title).toHaveAccessibleDescription(REQUIRED)
      expect(title).toHaveAttribute('aria-invalid', 'true')
      expect(posts(requests)).toHaveLength(0)
    },
  )

  it('shows the max-length message and sends no POST for 201 characters [AC-022]', async () => {
    const { user } = await renderEmptyDetail()
    const requests = recordRequests()
    const title = screen.getByRole('textbox', { name: 'Title' })
    await user.click(title)
    await user.paste('x'.repeat(201))

    await user.click(screen.getByRole('button', { name: 'Add to-do' }))

    expect(await screen.findByText(TOO_LONG)).toBeInTheDocument()
    expect(title).toHaveAccessibleDescription(TOO_LONG)
    expect(title).toHaveAttribute('aria-invalid', 'true')
    expect(posts(requests)).toHaveLength(0)
  })

  it('rejects an incomplete Due date with "Must be a valid date." and never shows YYYY-MM-DD, sending no POST [AC-023]', async () => {
    const { user } = await renderEmptyDetail()
    const requests = recordRequests()
    const due = screen.getByLabelText('Due date')
    // jsdom cannot hold a partial date entry, so report what a browser would.
    Object.defineProperty(due, 'validity', { value: { badInput: true }, configurable: true })
    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Call back')

    await user.click(screen.getByRole('button', { name: 'Add to-do' }))

    expect(await screen.findByText('Must be a valid date.')).toBeInTheDocument()
    expect(due).toHaveAccessibleDescription('Must be a valid date.')
    expect(due).toHaveAttribute('aria-invalid', 'true')
    expect(document.body).not.toHaveTextContent('YYYY-MM-DD')
    expect(posts(requests)).toHaveLength(0)
  })

  it('moves focus to Title after a submit blocked by a Title error [AC-030]', async () => {
    const { user } = await renderEmptyDetail()
    const button = screen.getByRole('button', { name: 'Add to-do' })

    await user.click(button)

    await screen.findByText(REQUIRED)
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveFocus()
  })

  it('removes the Title error and aria-invalid when typing after a failed submit, without another submit [AC-030]', async () => {
    const { user } = await renderEmptyDetail()
    const requests = recordRequests()
    const title = screen.getByRole('textbox', { name: 'Title' })
    await user.click(screen.getByRole('button', { name: 'Add to-do' }))
    await screen.findByText(REQUIRED)

    await user.type(title, 'C')

    await waitFor(() => expect(screen.queryByText(REQUIRED)).not.toBeInTheDocument())
    expect(title).not.toHaveAttribute('aria-invalid', 'true')
    expect(title).toHaveAccessibleDescription('')
    expect(posts(requests)).toHaveLength(0)
  })

  it('shows no error while typing before the first submit [AC-030]', async () => {
    const { user } = await renderEmptyDetail()
    const title = screen.getByRole('textbox', { name: 'Title' })

    await user.type(title, 'abc')
    await user.clear(title)

    expect(screen.queryByText(REQUIRED)).not.toBeInTheDocument()
    expect(title).not.toHaveAttribute('aria-invalid', 'true')
  })
})

/** Serves the contact's to-dos: `before` until a POST has been answered, then `after`. */
function serveTodosAround(getPath: string, before: Todo[], after: Todo[]) {
  let added = false
  const counter = { gets: 0 }
  server.use(
    http.get(`/api/contacts/${getPath}/todos`, () => {
      counter.gets += 1
      return HttpResponse.json(todosPage(added ? after : before))
    }),
  )
  return {
    counter,
    markAdded: () => {
      added = true
    },
  }
}

function todoGets(requests: ReturnType<typeof recordRequests>) {
  return requests.filter(
    (r) => r.method === 'GET' && /\/api\/contacts\/[^/]+\/todos$/.test(r.url.pathname),
  )
}

describe('ContactTodosSection: add form document order', () => {
  it('places the Add a to-do form before the to-dos list [AC-020]', async () => {
    const contact = aContact()
    serveContact(contact, { todos: [aTodo({ title: 'Call back' })] })
    renderWithProviders(<App />, { route: `/contacts/${contact.id}` })

    const list = await screen.findByRole('list', { name: 'To-dos' })

    const form = screen.getByRole('form', { name: 'Add a to-do' })
    expect(form.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('ContactTodosSection: add form sending', () => {
  it('sends one POST with the trimmed title, due date and this contact id [AC-024]', async () => {
    const { contact, user } = await renderEmptyDetail()
    const requests = recordRequests()
    server.use(
      http.post('/api/todos', () =>
        HttpResponse.json(aTodo({ title: 'Call back', contactId: contact.id }), { status: 201 }),
      ),
    )
    await user.type(screen.getByRole('textbox', { name: 'Title' }), '  Call back  ')
    await user.type(screen.getByLabelText('Due date'), '2026-03-01')

    await user.click(screen.getByRole('button', { name: 'Add to-do' }))

    await waitFor(() => expect(posts(requests)).toHaveLength(1))
    await waitFor(() => expect(posts(requests)[0]?.body).toBeDefined())
    expect(posts(requests)[0]?.body).toEqual({
      title: 'Call back',
      notes: null,
      dueDate: '2026-03-01',
      contactId: contact.id,
    })
  })

  it('sends dueDate null when only a title is entered [AC-024]', async () => {
    const { contact, user } = await renderEmptyDetail()
    const requests = recordRequests()
    server.use(
      http.post('/api/todos', () =>
        HttpResponse.json(aTodo({ title: 'Call back', contactId: contact.id }), { status: 201 }),
      ),
    )
    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Call back')

    await user.click(screen.getByRole('button', { name: 'Add to-do' }))

    await waitFor(() => expect(posts(requests)).toHaveLength(1))
    await waitFor(() => expect(posts(requests)[0]?.body).toBeDefined())
    expect(posts(requests)[0]?.body).toEqual({
      title: 'Call back',
      notes: null,
      dueDate: null,
      contactId: contact.id,
    })
  })
})

describe('ContactTodosSection: add form while adding', () => {
  it('shows a disabled Adding… button and sends no second POST on a second click or Enter [AC-025]', async () => {
    const { contact, user } = await renderEmptyDetail()
    const requests = recordRequests()
    const gate = deferred()
    server.use(
      http.post('/api/todos', async () => {
        await gate.promise
        return HttpResponse.json(aTodo({ title: 'Call back', contactId: contact.id }), {
          status: 201,
        })
      }),
    )
    const title = screen.getByRole('textbox', { name: 'Title' })
    await user.type(title, 'Call back')

    await user.click(screen.getByRole('button', { name: 'Add to-do' }))

    const adding = await screen.findByRole('button', { name: 'Adding…' })
    expect(adding).toBeDisabled()
    await user.click(adding)
    await user.type(title, '{Enter}')
    await waitFor(() => expect(posts(requests)).toHaveLength(1))
    expect(posts(requests)).toHaveLength(1)
    gate.resolve()
    await screen.findByRole('button', { name: 'Add to-do' })
    expect(posts(requests)).toHaveLength(1)
  })
})

describe('ContactTodosSection: add form success', () => {
  it('clears the form, focuses Title, announces the returned title, refetches and lists the new item [AC-026]', async () => {
    const { contact, user } = await renderEmptyDetail()
    const requests = recordRequests()
    const created = aTodo({ title: 'CALL BACK', contactId: contact.id })
    const todos = serveTodosAround(contact.id, [], [created])
    server.use(
      http.post('/api/todos', () => {
        todos.markAdded()
        return HttpResponse.json(created, { status: 201 })
      }),
    )
    const title = screen.getByRole('textbox', { name: 'Title' })
    await user.type(title, 'Call back')
    await user.type(screen.getByLabelText('Due date'), '2026-03-01')

    await user.click(screen.getByRole('button', { name: 'Add to-do' }))

    const region = screen.getByRole('status', { name: 'Notifications' })
    expect(await within(region).findByText('To-do "CALL BACK" added.')).toBeInTheDocument()
    const list = await screen.findByRole('list', { name: 'To-dos' })
    expect(within(list).getByText('CALL BACK')).toBeInTheDocument()
    expect(title).toHaveValue('')
    expect(screen.getByLabelText('Due date')).toHaveValue('')
    expect(title).toHaveFocus()
    expect(title).not.toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add to-do' })).toBeEnabled()
    expect(todoGets(requests)).toHaveLength(1)
  })

  it('clears the form, focuses Title, shows the notice and re-enables the button while the to-dos reload is held [AC-025] [AC-026]', async () => {
    const { contact, user } = await renderEmptyDetail()
    const created = aTodo({ title: 'CALL BACK', contactId: contact.id })
    const gate = deferred()
    let gets = 0
    server.use(
      http.get(`/api/contacts/${contact.id}/todos`, async () => {
        gets += 1
        await gate.promise
        return HttpResponse.json(todosPage([created]))
      }),
      http.post('/api/todos', () => HttpResponse.json(created, { status: 201 })),
    )
    const title = screen.getByRole('textbox', { name: 'Title' })
    await user.type(title, 'Call back')
    await user.type(screen.getByLabelText('Due date'), '2026-03-01')

    await user.click(screen.getByRole('button', { name: 'Add to-do' }))

    const region = screen.getByRole('status', { name: 'Notifications' })
    expect(await within(region).findByText('To-do "CALL BACK" added.')).toBeInTheDocument()
    await waitFor(() => expect(gets).toBe(1))
    expect(title).toHaveValue('')
    expect(screen.getByLabelText('Due date')).toHaveValue('')
    expect(title).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Add to-do' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: 'Adding…' })).not.toBeInTheDocument()

    gate.resolve()

    const list = await screen.findByRole('list', { name: 'To-dos' })
    expect(within(list).getByText('CALL BACK')).toBeInTheDocument()
  })

  it('lists the new item when the route holds an uppercase GUID and the API returns the lowercase id [AC-026]', async () => {
    const lower = '0190a1b2-c3d4-7e5f-8a6b-abcdef012345'
    const upper = lower.toUpperCase()
    const contact = aContact({ id: lower })
    const created = aTodo({ title: 'Call back', contactId: lower })
    server.use(http.get(`/api/contacts/${upper}`, () => HttpResponse.json(contact)))
    const todos = serveTodosAround(upper, [], [created])
    server.use(
      http.post('/api/todos', () => {
        todos.markAdded()
        return HttpResponse.json(created, { status: 201 })
      }),
    )
    const { user } = renderWithProviders(<App />, { route: `/contacts/${upper}` })
    await screen.findByText('No to-dos for this contact yet.')
    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Call back')

    await user.click(screen.getByRole('button', { name: 'Add to-do' }))

    const list = await screen.findByRole('list', { name: 'To-dos' })
    expect(within(list).getByText('Call back')).toBeInTheDocument()
    expect(todos.counter.gets).toBe(2)
  })
})

const GENERIC = "The to-do couldn't be added. Try again."

/** Types a client-valid title (and optional due date) and clicks Add to-do. */
async function fillAndSubmit(
  user: Awaited<ReturnType<typeof renderEmptyDetail>>['user'],
  due?: string,
) {
  await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Call back')
  if (due) await user.type(screen.getByLabelText('Due date'), due)
  await user.click(screen.getByRole('button', { name: 'Add to-do' }))
}

describe('ContactTodosSection: add form server errors', () => {
  it('shows 400 title and dueDate messages verbatim under their fields, keeps values, focuses Title [AC-027, AC-030]', async () => {
    const { user } = await renderEmptyDetail()
    const dueMessage = 'Must be a valid date in YYYY-MM-DD format.'
    server.use(
      http.post('/api/todos', () =>
        validationProblem({ title: [TOO_LONG], dueDate: [dueMessage] }),
      ),
    )

    await fillAndSubmit(user, '2026-03-01')

    const title = screen.getByRole('textbox', { name: 'Title' })
    const due = screen.getByLabelText('Due date')
    expect(await screen.findByText(TOO_LONG)).toBeInTheDocument()
    expect(screen.getByText(dueMessage)).toBeInTheDocument()
    expect(title).toHaveAccessibleDescription(TOO_LONG)
    expect(title).toHaveAttribute('aria-invalid', 'true')
    expect(due).toHaveAccessibleDescription(dueMessage)
    expect(due).toHaveAttribute('aria-invalid', 'true')
    expect(title).toHaveValue('Call back')
    expect(due).toHaveValue('2026-03-01')
    expect(title).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Add to-do' })).toBeEnabled()
  })

  it('shows a 400 notes message in an alert [AC-027, AC-030]', async () => {
    const { user } = await renderEmptyDetail()
    server.use(http.post('/api/todos', () => validationProblem({ notes: ['Something odd.'] })))

    await fillAndSubmit(user)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Something odd.')
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue('Call back')
    expect(screen.getByRole('textbox', { name: 'Title' })).not.toHaveAttribute(
      'aria-invalid',
      'true',
    )
  })

  it('shows the contact-gone alert with a Go to contacts link and never the API message [AC-028]', async () => {
    const { user } = await renderEmptyDetail()
    const apiMessage = 'Must refer to an existing contact.'
    server.use(http.post('/api/todos', () => validationProblem({ contactId: [apiMessage] })))

    await fillAndSubmit(user)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('This contact no longer exists.')
    expect(within(alert).getByRole('link', { name: 'Go to contacts' })).toHaveAttribute(
      'href',
      '/contacts',
    )
    expect(screen.queryByText(apiMessage)).not.toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(apiMessage)
    expect(screen.getByRole('textbox', { name: 'Title' })).not.toHaveAttribute(
      'aria-invalid',
      'true',
    )
  })

  it.each([
    ['a 500 problem', () => problemJson(500)],
    ['a network error', () => HttpResponse.error()],
    ['a 400 without errors', () => problemJson(400)],
  ])(
    'shows the generic alert, keeps the values and re-enables the button for %s [AC-029]',
    async (_label, respond) => {
      const { user } = await renderEmptyDetail()
      server.use(http.post('/api/todos', respond))

      await fillAndSubmit(user, '2026-03-01')

      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent(GENERIC)
      expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue('Call back')
      expect(screen.getByLabelText('Due date')).toHaveValue('2026-03-01')
      expect(screen.getByRole('button', { name: 'Add to-do' })).toBeEnabled()
      expect(screen.queryByRole('button', { name: 'Adding…' })).not.toBeInTheDocument()
    },
  )

  it('removes the server Title error when Title is edited, without a submit [AC-030]', async () => {
    const { user } = await renderEmptyDetail()
    const requests = recordRequests()
    server.use(http.post('/api/todos', () => validationProblem({ title: [TOO_LONG] })))
    await fillAndSubmit(user)
    const title = screen.getByRole('textbox', { name: 'Title' })
    await screen.findByText(TOO_LONG)

    await user.type(title, 'x')

    await waitFor(() => expect(screen.queryByText(TOO_LONG)).not.toBeInTheDocument())
    expect(title).not.toHaveAttribute('aria-invalid', 'true')
    expect(title).toHaveAccessibleDescription('')
    expect(posts(requests)).toHaveLength(1)
  })

  it('moves focus to Due date for a 400 on dueDate only, with aria-invalid and a description [AC-030]', async () => {
    const { user } = await renderEmptyDetail()
    const dueMessage = 'Must be a valid date in YYYY-MM-DD format.'
    server.use(http.post('/api/todos', () => validationProblem({ dueDate: [dueMessage] })))

    await fillAndSubmit(user, '2026-03-01')

    const due = screen.getByLabelText('Due date')
    expect(await screen.findByText(dueMessage)).toBeInTheDocument()
    expect(due).toHaveAttribute('aria-invalid', 'true')
    expect(due).toHaveAccessibleDescription(dueMessage)
    expect(due).toHaveFocus()
    expect(screen.getByRole('textbox', { name: 'Title' })).not.toHaveAttribute(
      'aria-invalid',
      'true',
    )
  })
})

describe('ContactTodosSection: add form resubmitting', () => {
  it('clears the previous server errors while the second attempt is held, then shows only the new error [AC-031]', async () => {
    const { user } = await renderEmptyDetail()
    const dueMessage = 'Must be a valid date in YYYY-MM-DD format.'
    const gate = deferred()
    let attempt = 0
    server.use(
      http.post('/api/todos', async () => {
        attempt += 1
        if (attempt === 1) return validationProblem({ title: [TOO_LONG] })
        await gate.promise
        return validationProblem({ dueDate: [dueMessage] })
      }),
    )
    await fillAndSubmit(user)
    await screen.findByText(TOO_LONG)

    await user.click(screen.getByRole('button', { name: 'Add to-do' }))

    await screen.findByRole('button', { name: 'Adding…' })
    expect(screen.queryByText(TOO_LONG)).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Title' })).not.toHaveAttribute(
      'aria-invalid',
      'true',
    )
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    gate.resolve()
    expect(await screen.findByText(dueMessage)).toBeInTheDocument()
    expect(screen.queryByText(TOO_LONG)).not.toBeInTheDocument()
    expect(screen.getByLabelText('Due date')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('textbox', { name: 'Title' })).not.toHaveAttribute(
      'aria-invalid',
      'true',
    )
  })

  it('removes the generic alert and shows the notice when a retry succeeds after a 500 [AC-031]', async () => {
    const { contact, user } = await renderEmptyDetail()
    let attempt = 0
    server.use(
      http.post('/api/todos', () => {
        attempt += 1
        if (attempt === 1) return problemJson(500)
        return HttpResponse.json(aTodo({ title: 'Call back', contactId: contact.id }), {
          status: 201,
        })
      }),
    )
    await fillAndSubmit(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(GENERIC)

    await user.click(screen.getByRole('button', { name: 'Add to-do' }))

    const region = screen.getByRole('status', { name: 'Notifications' })
    expect(await within(region).findByText('To-do "Call back" added.')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(GENERIC)).not.toBeInTheDocument()
  })
})

describe('ContactTodosSection: add form re-checks after a failed add', () => {
  it.each([
    ['a 400 on title', () => validationProblem({ title: [TOO_LONG] }), TOO_LONG],
    ['a 500', () => problemJson(500), null],
  ])(
    'shows Required. as Title description with aria-invalid when Title is cleared after %s, without a submit [AC-030]',
    async (_label, respond, serverText) => {
      const { user } = await renderEmptyDetail()
      const requests = recordRequests()
      server.use(http.post('/api/todos', respond))
      await fillAndSubmit(user)
      if (serverText) await screen.findByText(serverText)
      else await screen.findByRole('alert')
      const title = screen.getByRole('textbox', { name: 'Title' })

      await user.clear(title)

      expect(await screen.findByText(REQUIRED)).toBeInTheDocument()
      expect(title).toHaveAccessibleDescription(REQUIRED)
      expect(title).toHaveAttribute('aria-invalid', 'true')
      expect(posts(requests)).toHaveLength(1)
    },
  )

  it('keeps the Due date server error when only Title is edited [AC-030]', async () => {
    const { user } = await renderEmptyDetail()
    const dueMessage = 'Must be a valid date in YYYY-MM-DD format.'
    server.use(
      http.post('/api/todos', () =>
        validationProblem({ title: [TOO_LONG], dueDate: [dueMessage] }),
      ),
    )
    await fillAndSubmit(user, '2026-03-01')
    await screen.findByText(TOO_LONG)

    await user.type(screen.getByRole('textbox', { name: 'Title' }), 'x')

    await waitFor(() => expect(screen.queryByText(TOO_LONG)).not.toBeInTheDocument())
    expect(screen.getByText(dueMessage)).toBeInTheDocument()
    expect(screen.getByLabelText('Due date')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Due date')).toHaveAccessibleDescription(dueMessage)
  })

  it('clears the generic alert when a resubmit is blocked by a client rule, and sends no POST [AC-031]', async () => {
    const { user } = await renderEmptyDetail()
    const requests = recordRequests()
    server.use(http.post('/api/todos', () => problemJson(500)))
    await fillAndSubmit(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(GENERIC)
    await user.clear(screen.getByRole('textbox', { name: 'Title' }))

    await user.click(screen.getByRole('button', { name: 'Add to-do' }))

    expect(await screen.findByText(REQUIRED)).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(GENERIC)).not.toBeInTheDocument()
    expect(posts(requests)).toHaveLength(1)
  })
})
