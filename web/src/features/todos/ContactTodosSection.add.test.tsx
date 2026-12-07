import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { App } from '../../App'
import { deferred } from '../../test/deferred'
import { serveContact } from '../../test/msw/contactHandlers'
import { aContact, aTodo, todosPage } from '../../test/msw/fixtures'
import { problemJson } from '../../test/msw/problems'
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
