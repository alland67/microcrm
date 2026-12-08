import { act, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, onTestFinished } from 'vitest'
import { App } from '../../App'
import { deferred, type Deferred } from '../../test/deferred'
import { serveContact } from '../../test/msw/contactHandlers'
import { aContact, contactsPage, todosPage } from '../../test/msw/fixtures'
import { problemJson } from '../../test/msw/problems'
import { recordRequests } from '../../test/msw/requests'
import { server } from '../../test/msw/server'
import { renderWithProviders } from '../../test/renderWithProviders'

const WARNING = 'Their to-dos will be kept but will no longer be linked to a contact.'

async function renderDetail() {
  const contact = aContact({ firstName: 'Ada', lastName: 'Lovelace' })
  serveContact(contact, { todos: [] })
  const requests = recordRequests()
  const rendered = renderWithProviders(<App />, { route: `/contacts/${contact.id}` })
  await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' })
  return { contact, requests, ...rendered }
}

async function openDialog(user: Awaited<ReturnType<typeof renderDetail>>['user']) {
  await user.click(screen.getByRole('button', { name: 'Delete contact' }))
  return screen.findByRole('dialog', { name: 'Delete "Ada Lovelace"?' })
}

const deletes = (requests: { method: string }[]) => requests.filter((r) => r.method === 'DELETE')

describe('ContactDetailPage delete dialog', () => {
  it('opens a named, described dialog with Cancel and Delete, focuses Cancel and sends no DELETE [AC-055]', async () => {
    const { user, requests } = await renderDetail()

    const dialog = await openDialog(user)

    expect(dialog).toHaveAccessibleDescription(WARNING)
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    const cancel = screen.getByRole('button', { name: 'Cancel' })
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument()
    expect(cancel).toHaveFocus()
    expect(deletes(requests)).toHaveLength(0)
  })

  it('closes with Cancel, sends no DELETE and returns focus to Delete contact [AC-056]', async () => {
    const { user, requests } = await renderDetail()
    await openDialog(user)

    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Delete contact' })).toHaveFocus()
    expect(deletes(requests)).toHaveLength(0)
  })

  it('closes with Escape, sends no DELETE and returns focus to Delete contact [AC-056]', async () => {
    const { user, requests } = await renderDetail()
    await openDialog(user)

    await user.keyboard('{Escape}')

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('button', { name: 'Delete contact' })).toHaveFocus()
    expect(deletes(requests)).toHaveLength(0)
  })

  it('wraps Tab from Delete back to Cancel [NFR-007]', async () => {
    const { user } = await renderDetail()
    await openDialog(user)
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()

    await user.tab()
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveFocus()

    await user.tab()
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
  })

  it('wraps Shift+Tab from Cancel to Delete [NFR-007]', async () => {
    const { user } = await renderDetail()
    await openDialog(user)
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()

    await user.tab({ shift: true })

    expect(screen.getByRole('button', { name: 'Delete' })).toHaveFocus()
  })

  it('marks the page behind the dialog inert while open and restores it on close [NFR-007]', async () => {
    const { user } = await renderDetail()
    const behind = () => [
      screen.getByRole('button', { name: 'Delete contact' }),
      screen.getByRole('link', { name: 'Edit' }),
      screen.getByRole('link', { name: 'Contacts' }),
    ]
    for (const el of behind()) expect(el.closest('[inert]')).toBeNull()

    const dialog = await openDialog(user)

    for (const el of behind()) expect(el.closest('[inert]')).not.toBeNull()
    expect(dialog.closest('[inert]')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    for (const el of behind()) expect(el.closest('[inert]')).toBeNull()
  })

  it('keeps an unrelated inert sibling inert after the dialog closes [NFR-007]', async () => {
    const sibling = document.createElement('div')
    sibling.setAttribute('inert', '')
    document.body.appendChild(sibling)
    onTestFinished(() => {
      sibling.remove()
    })
    const { user } = await renderDetail()

    await openDialog(user)
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    expect(sibling).toHaveAttribute('inert')
  })

  it('does not reopen the dialog when the contact reloads after a failed refetch [AC-056]', async () => {
    const { user, contact, queryClient } = await renderDetail()
    await openDialog(user)
    let calls = 0
    server.use(
      http.get(`/api/contacts/${contact.id}`, () => {
        calls += 1
        return calls === 1 ? problemJson(500) : HttpResponse.json(contact)
      }),
    )

    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ['contacts', 'detail', contact.id] })
    })
    await screen.findByRole('alert')
    await user.click(await screen.findByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' })).toBeVisible()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

const DELETE_FAILED = "The contact couldn't be deleted. Try again."

type DeleteOutcome = 'no-content' | 'not-found' | 'server-error' | 'network-error'

const listGets = (requests: { method: string; url: URL }[]) =>
  requests.filter((r) => r.method === 'GET' && r.url.pathname === '/api/contacts')
const contactGets = (requests: { method: string; url: URL }[], id: string) =>
  requests.filter((r) => r.method === 'GET' && r.url.pathname === `/api/contacts/${id}`)

/**
 * Serves the contact, its to-dos, a DELETE with the given outcome and a stateful list: once a
 * DELETE has succeeded (204 or 404) the list no longer contains the contact. The DELETE is held
 * until `deleteGate` resolves; list GETs after a successful delete are held until `listGate` does.
 */
function serveDelete(
  contact: ReturnType<typeof aContact>,
  outcome: DeleteOutcome,
  gates: { deleteGate?: Deferred<void>; listGate?: Deferred<void> } = {},
) {
  let gone = false
  server.use(
    http.get('/api/contacts', async () => {
      if (gone && gates.listGate) await gates.listGate.promise
      return HttpResponse.json(contactsPage(gone ? [] : [contact]))
    }),
    http.delete(`/api/contacts/${contact.id}`, async () => {
      if (gates.deleteGate) await gates.deleteGate.promise
      if (outcome === 'no-content') {
        gone = true
        return new HttpResponse(null, { status: 204 })
      }
      if (outcome === 'not-found') {
        gone = true
        return problemJson(404)
      }
      if (outcome === 'server-error') return problemJson(500)
      return HttpResponse.error()
    }),
  )
}

async function renderForDelete(
  outcome: DeleteOutcome,
  gates: { deleteGate?: Deferred<void>; listGate?: Deferred<void> } = {},
) {
  const contact = aContact({ firstName: 'Ada', lastName: 'Lovelace' })
  serveContact(contact, { todos: [] })
  serveDelete(contact, outcome, gates)
  const requests = recordRequests()
  const rendered = renderWithProviders(<App />, { route: `/contacts/${contact.id}` })
  await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' })
  return { contact, requests, ...rendered }
}

async function renderFromList(
  outcome: DeleteOutcome,
  gates: { deleteGate?: Deferred<void>; listGate?: Deferred<void> } = {},
) {
  const contact = aContact({ firstName: 'Ada', lastName: 'Lovelace' })
  serveContact(contact, { todos: [] })
  serveDelete(contact, outcome, gates)
  const requests = recordRequests()
  const rendered = renderWithProviders(<App />, { route: '/contacts' })
  await rendered.user.click(await screen.findByRole('link', { name: 'Ada Lovelace' }))
  await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' })
  return { contact, requests, ...rendered }
}

type Rendered = Awaited<ReturnType<typeof renderForDelete>>

/** Opens the dialog, clicks Delete and waits until the DELETE has reached the server. */
async function startDelete(r: Rendered) {
  const dialog = await openDialog(r.user)
  await r.user.click(within(dialog).getByRole('button', { name: 'Delete' }))
  await waitFor(() => expect(deletes(r.requests)).toHaveLength(1))
  return dialog
}

/** jsdom keeps focus on a control that becomes disabled; browsers drop it to the body. */
function dropFocus() {
  const el = document.activeElement as HTMLButtonElement
  el.disabled = false
  el.blur()
  el.disabled = true
}

async function expectDeletedOutcome(r: Rendered) {
  await waitFor(() => expect(r.getLocation().pathname).toBe('/contacts'))
  expect(r.getLocation().search).toBe('')
  expect(
    await within(screen.getByRole('status', { name: 'Notifications' })).findByText(
      'Contact "Ada Lovelace" deleted.',
    ),
  ).toBeInTheDocument()
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
}

describe('ContactDetailPage delete: sending and in progress', () => {
  it('sends one DELETE and, while it is held, disables both buttons, shows Deleting… and ignores Escape [AC-057]', async () => {
    const deleteGate = deferred()
    const r = await renderForDelete('no-content', { deleteGate })

    const dialog = await startDelete(r)

    expect(await within(dialog).findByRole('button', { name: 'Deleting…' })).toBeDisabled()
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeDisabled()
    expect(within(dialog).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
    await r.user.keyboard('{Escape}')
    expect(screen.getByRole('dialog', { name: 'Delete "Ada Lovelace"?' })).toBeInTheDocument()
    dropFocus()
    await r.user.keyboard('{Escape}')
    expect(screen.getByRole('dialog', { name: 'Delete "Ada Lovelace"?' })).toBeInTheDocument()
    expect(deletes(r.requests)).toHaveLength(1)

    deleteGate.resolve()
    await waitFor(() => expect(r.getLocation().pathname).toBe('/contacts'))
  })

  it.each([
    ['Tab', false],
    ['Shift+Tab', true],
  ])(
    'keeps focus inside the dialog on %s when focus has dropped to the body while the DELETE is held [AC-057] [NFR-007]',
    async (_name, shift) => {
      const deleteGate = deferred()
      const r = await renderForDelete('no-content', { deleteGate })
      const dialog = await startDelete(r)
      await within(dialog).findByRole('button', { name: 'Deleting…' })
      dropFocus()
      expect(document.body).toHaveFocus()

      await r.user.tab({ shift })

      expect(dialog.contains(document.activeElement)).toBe(true)
      expect(screen.getByRole('dialog', { name: 'Delete "Ada Lovelace"?' })).toBeInTheDocument()

      deleteGate.resolve()
      await waitFor(() => expect(r.getLocation().pathname).toBe('/contacts'))
    },
  )
})

describe('ContactDetailPage delete: success and already deleted', () => {
  it('goes to /contacts with the deleted notice and Back does not show the contact after a 204 [AC-058]', async () => {
    const r = await renderForDelete('no-content')

    await startDelete(r)
    await expectDeletedOutcome(r)

    await r.goBack()
    expect(r.getLocation().pathname).not.toBe(`/contacts/${r.contact.id}`)
    expect(
      screen.queryByRole('heading', { level: 1, name: 'Ada Lovelace' }),
    ).not.toBeInTheDocument()
  })

  it('shows the loading state then the list without the contact, fetching the list twice and the contact once, after a 204 [AC-058]', async () => {
    const listGate = deferred()
    const r = await renderFromList('no-content', { listGate })

    await startDelete(r)
    await expectDeletedOutcome(r)

    expect(await screen.findByText('Loading contacts…')).toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByRole('status')).toHaveTextContent(
      'Loading contacts…',
    )
    expect(screen.queryByRole('table')).not.toBeInTheDocument()

    listGate.resolve()

    await waitFor(() => expect(screen.queryByText('Loading contacts…')).not.toBeInTheDocument())
    expect(screen.queryByRole('link', { name: 'Ada Lovelace' })).not.toBeInTheDocument()
    expect(listGets(r.requests)).toHaveLength(2)
    expect(contactGets(r.requests, r.contact.id)).toHaveLength(1)
  })

  it('treats a 404 as deleted: same address, notice and refetched list without the contact [AC-059]', async () => {
    const listGate = deferred()
    const r = await renderFromList('not-found', { listGate })

    await startDelete(r)
    await expectDeletedOutcome(r)

    expect(await screen.findByText('Loading contacts…')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()

    listGate.resolve()

    await waitFor(() => expect(screen.queryByText('Loading contacts…')).not.toBeInTheDocument())
    expect(screen.queryByRole('link', { name: 'Ada Lovelace' })).not.toBeInTheDocument()
    expect(listGets(r.requests)).toHaveLength(2)
    expect(contactGets(r.requests, r.contact.id)).toHaveLength(1)
    expect(deletes(r.requests)).toHaveLength(1)

    await r.goBack()
    expect(
      screen.queryByRole('heading', { level: 1, name: 'Ada Lovelace' }),
    ).not.toBeInTheDocument()
  })
})

describe('ContactDetailPage delete: failure', () => {
  it.each([
    ['a 500 problem', 'server-error'],
    ['a network error', 'network-error'],
  ] as const)(
    'keeps the dialog open with an alert and enabled buttons after %s [AC-060]',
    async (_name, outcome) => {
      const r = await renderForDelete(outcome)

      const dialog = await startDelete(r)

      const alert = await within(dialog).findByRole('alert')
      expect(alert).toHaveTextContent(DELETE_FAILED)
      expect(within(dialog).getByRole('button', { name: 'Delete' })).toBeEnabled()
      expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeEnabled()
      expect(r.getLocation().pathname).toBe(`/contacts/${r.contact.id}`)
      expect(screen.getByRole('dialog', { name: 'Delete "Ada Lovelace"?' })).toBeInTheDocument()
      expect(deletes(r.requests)).toHaveLength(1)
    },
  )
})

const LOWER_ID = '0190a1b2-c3d4-7e5f-8a6b-abcdef012345'

/** Renders the detail page at `routeId` (the API echoes the lowercase id); serves any id case. */
async function renderAtRoute(routeId: string) {
  const contact = aContact({ id: LOWER_ID, firstName: 'Ada', lastName: 'Lovelace' })
  let gone = false
  server.use(
    http.get('/api/contacts/:id', ({ params }) =>
      String(params.id).toLowerCase() === LOWER_ID ? HttpResponse.json(contact) : problemJson(404),
    ),
    http.get('/api/contacts/:id/todos', () => HttpResponse.json(todosPage([]))),
    http.delete('/api/contacts/:id', () => {
      gone = true
      return new HttpResponse(null, { status: 204 })
    }),
    http.get('/api/contacts', () => HttpResponse.json(contactsPage(gone ? [] : [contact]))),
  )
  const requests = recordRequests()
  const rendered = renderWithProviders(<App />, { route: `/contacts/${routeId}` })
  await screen.findByRole('heading', { level: 1, name: 'Ada Lovelace' })
  return { contact, requests, ...rendered }
}

describe('ContactDetailPage delete: cache after success', () => {
  it.each([
    ['an uppercase GUID', LOWER_ID.toUpperCase()],
    ['a lowercase GUID', LOWER_ID],
  ])(
    'leaves no cached contact detail or to-dos query after a 204 from a route with %s [AC-058]',
    async (_name, routeId) => {
      const r = await renderAtRoute(routeId)

      await openDialog(r.user)
      await r.user.click(screen.getByRole('button', { name: 'Delete' }))
      await waitFor(() => expect(r.getLocation().pathname).toBe('/contacts'))
      await waitFor(() => expect(screen.queryByText('Loading contacts…')).not.toBeInTheDocument())

      const cache = r.queryClient.getQueryCache()
      expect(cache.findAll({ queryKey: ['contacts', 'detail'] })).toHaveLength(0)
      expect(cache.findAll({ queryKey: ['todos'] })).toHaveLength(0)
    },
  )
})

describe('ContactDetailPage delete: notice announcement', () => {
  it('inserts the deleted notice while the notifications region is no longer inert [AC-058] [NFR-007]', async () => {
    const r = await renderForDelete('no-content')
    const region = screen.getByRole('status', { name: 'Notifications' })
    const notice = 'Contact "Ada Lovelace" deleted.'
    let inertWhenInserted: boolean | null = null
    const observer = new MutationObserver(() => {
      if (inertWhenInserted === null && (region.textContent ?? '').includes(notice)) {
        inertWhenInserted = region.closest('[inert]') !== null
      }
    })
    observer.observe(region, { childList: true, subtree: true, characterData: true })
    onTestFinished(() => {
      observer.disconnect()
    })

    await openDialog(r.user)
    await r.user.click(screen.getByRole('button', { name: 'Delete' }))
    await within(screen.getByRole('status', { name: 'Notifications' })).findByText(notice)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    expect(inertWhenInserted).toBe(false)
  })
})

describe('ContactDetailPage delete: keyboard after a failure', () => {
  it('keeps Tab and Shift+Tab inside the dialog after a 500 when focus has dropped to the body [AC-060] [NFR-007]', async () => {
    const r = await renderForDelete('server-error')
    const dialog = await startDelete(r)
    await within(dialog).findByRole('alert')
    const blur = () => (document.activeElement as HTMLElement).blur()

    blur()
    expect(document.body).toHaveFocus()
    await r.user.tab()
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus()

    blur()
    expect(document.body).toHaveFocus()
    await r.user.tab({ shift: true })
    expect(within(dialog).getByRole('button', { name: 'Delete' })).toHaveFocus()
  })
})
