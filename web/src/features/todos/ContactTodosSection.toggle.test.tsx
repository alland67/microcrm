import { act, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import type { Todo } from '../../api/types'
import { App } from '../../App'
import { deferred } from '../../test/deferred'
import { serveContact } from '../../test/msw/contactHandlers'
import { aContact, aTodo, todosPage } from '../../test/msw/fixtures'
import { problemJson } from '../../test/msw/problems'
import { recordRequests } from '../../test/msw/requests'
import { server } from '../../test/msw/server'
import { renderWithProviders } from '../../test/renderWithProviders'

function actionPosts(requests: ReturnType<typeof recordRequests>, todo: Todo, action: string) {
  return requests.filter(
    (r) => r.method === 'POST' && r.url.pathname === `/api/todos/${todo.id}/${action}`,
  )
}

function todosGets(requests: ReturnType<typeof recordRequests>, contactId: string) {
  return requests.filter(
    (r) => r.method === 'GET' && r.url.pathname === `/api/contacts/${contactId}/todos`,
  )
}

/** Renders the detail page for a contact with an open `Call back` and a done `Send invoice`. */
async function renderDetail() {
  const contact = aContact()
  const callBack = aTodo({ title: 'Call back', contactId: contact.id })
  const invoice = aTodo({
    title: 'Send invoice',
    contactId: contact.id,
    isDone: true,
    completedAt: '2026-01-02T09:00:00+00:00',
  })
  serveContact(contact, { todos: [callBack, invoice] })
  const result = renderWithProviders(<App />, { route: `/contacts/${contact.id}` })
  await screen.findByText('2 to-dos')
  return { contact, callBack, invoice, ...result }
}

describe('ContactTodosSection: complete and reopen', () => {
  it('sends one complete POST for an open to-do and shows it checked on a 200 [AC-032]', async () => {
    const { callBack, user } = await renderDetail()
    server.use(
      http.post(`/api/todos/${callBack.id}/complete`, () =>
        HttpResponse.json({ ...callBack, isDone: true, completedAt: '2026-01-03T09:00:00+00:00' }),
      ),
    )
    const requests = recordRequests()

    await user.click(screen.getByRole('checkbox', { name: 'Call back' }))

    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Call back' })).toBeChecked())
    expect(actionPosts(requests, callBack, 'complete')).toHaveLength(1)
  })

  it('sends one reopen POST for a done to-do and shows it unchecked on a 200 [AC-033]', async () => {
    const { invoice, user } = await renderDetail()
    server.use(
      http.post(`/api/todos/${invoice.id}/reopen`, () =>
        HttpResponse.json({ ...invoice, isDone: false, completedAt: null }),
      ),
    )
    const requests = recordRequests()

    await user.click(screen.getByRole('checkbox', { name: 'Send invoice' }))

    await waitFor(() =>
      expect(screen.getByRole('checkbox', { name: 'Send invoice' })).not.toBeChecked(),
    )
    expect(actionPosts(requests, invoice, 'reopen')).toHaveLength(1)
  })

  it('disables only the toggled to-do and keeps its previous state while the request is held [AC-034]', async () => {
    const { callBack, user } = await renderDetail()
    const gate = deferred()
    server.use(
      http.post(`/api/todos/${callBack.id}/complete`, async () => {
        await gate.promise
        return HttpResponse.json({ ...callBack, isDone: true })
      }),
    )

    await user.click(screen.getByRole('checkbox', { name: 'Call back' }))

    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Call back' })).toBeDisabled())
    expect(screen.getByRole('checkbox', { name: 'Call back' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Send invoice' })).toBeEnabled()

    gate.resolve()

    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Call back' })).toBeChecked())
    expect(screen.getByRole('checkbox', { name: 'Call back' })).toBeEnabled()
  })

  it('updates the item from the response without a second to-dos GET [AC-032]', async () => {
    const { contact, callBack, user } = await renderDetail()
    server.use(
      http.post(`/api/todos/${callBack.id}/complete`, () =>
        HttpResponse.json({ ...callBack, isDone: true }),
      ),
    )
    const requests = recordRequests()

    await user.click(screen.getByRole('checkbox', { name: 'Call back' }))
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Call back' })).toBeChecked())
    // Give a wrongly sent refetch time to start before counting; a negative can't be awaited.
    await new Promise((resolve) => setTimeout(resolve, 100))

    expect(todosGets(requests, contact.id)).toHaveLength(0)
  })
})

/**
 * jsdom keeps focus on a control that becomes disabled and ignores blur() on a disabled one;
 * browsers drop focus to the body. Enable it for a moment, blur it, then disable it again.
 */
function dropFocus(box: HTMLElement) {
  const input = box as HTMLInputElement
  input.disabled = false
  input.blur()
  input.disabled = true
}

describe('ContactTodosSection: complete races and route ids', () => {
  it('keeps a to-do checked when a refetch started before the tick answers late with the old list [AC-032]', async () => {
    const { contact, callBack, invoice, user, queryClient } = await renderDetail()
    const gate = deferred()
    // Like a real server: a GET that begins before the complete was applied sees the old list.
    let applied = false
    let held = false
    server.use(
      http.get(`/api/contacts/${contact.id}/todos`, async () => {
        const stale = !applied
        if (stale && !held) {
          held = true
          await gate.promise
        }
        const items = stale ? [callBack, invoice] : [{ ...callBack, isDone: true }, invoice]
        return HttpResponse.json(todosPage(items))
      }),
      http.post(`/api/todos/${callBack.id}/complete`, () => {
        applied = true
        return HttpResponse.json({ ...callBack, isDone: true })
      }),
    )
    const requests = recordRequests()
    act(() => {
      void queryClient.invalidateQueries({ queryKey: ['todos', 'contact', contact.id] })
    })
    await waitFor(() => expect(todosGets(requests, contact.id)).toHaveLength(1))

    await user.click(screen.getByRole('checkbox', { name: 'Call back' }))
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Call back' })).toBeChecked())
    gate.resolve()
    // Let the stale response settle before asserting the box is still checked.
    await new Promise((resolve) => setTimeout(resolve, 100))

    expect(screen.getByRole('checkbox', { name: 'Call back' })).toBeChecked()
  })

  it('checks the box when the route holds an uppercase GUID and the API returns the lowercase id [AC-032]', async () => {
    const lower = '0190a1b2-c3d4-7e5f-8a6b-abcdef012345'
    const upper = lower.toUpperCase()
    const contact = aContact({ id: lower })
    const callBack = aTodo({ title: 'Call back', contactId: lower })
    server.use(
      http.get(`/api/contacts/${upper}`, () => HttpResponse.json(contact)),
      http.get(`/api/contacts/${upper}/todos`, () => HttpResponse.json(todosPage([callBack]))),
      http.post(`/api/todos/${callBack.id}/complete`, () =>
        HttpResponse.json({ ...callBack, isDone: true }),
      ),
    )
    const { user } = renderWithProviders(<App />, { route: `/contacts/${upper}` })
    await screen.findByText('1 to-do')

    await user.click(screen.getByRole('checkbox', { name: 'Call back' }))

    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Call back' })).toBeChecked())
  })

  it('returns focus to the checkbox after a complete settles with a 200 [AC-034]', async () => {
    const { callBack, user } = await renderDetail()
    const gate = deferred()
    server.use(
      http.post(`/api/todos/${callBack.id}/complete`, async () => {
        await gate.promise
        return HttpResponse.json({ ...callBack, isDone: true })
      }),
    )
    const box = screen.getByRole('checkbox', { name: 'Call back' })
    box.focus()
    await user.keyboard(' ')
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Call back' })).toBeDisabled())
    // jsdom keeps focus on a disabled control; browsers drop it. Mimic the browser.
    dropFocus(screen.getByRole('checkbox', { name: 'Call back' }))
    expect(document.body).toHaveFocus()

    gate.resolve()

    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Call back' })).toBeChecked())
    expect(screen.getByRole('checkbox', { name: 'Call back' })).toHaveFocus()
  })

  it('returns focus to the unchecked, enabled checkbox after a complete fails with a 500 [AC-034]', async () => {
    const { callBack, user } = await renderDetail()
    const gate = deferred()
    server.use(
      http.post(`/api/todos/${callBack.id}/complete`, async () => {
        await gate.promise
        return problemJson(500)
      }),
    )
    const box = screen.getByRole('checkbox', { name: 'Call back' })
    box.focus()
    await user.keyboard(' ')
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Call back' })).toBeDisabled())
    // jsdom keeps focus on a disabled control; browsers drop it. Mimic the browser.
    dropFocus(screen.getByRole('checkbox', { name: 'Call back' }))
    expect(document.body).toHaveFocus()

    gate.resolve()

    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Call back' })).toBeEnabled())
    expect(screen.getByRole('checkbox', { name: 'Call back' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Call back' })).toHaveFocus()
  })

  it('does not pull focus back when the owner moved it to another control while pending [AC-034]', async () => {
    const { callBack, user } = await renderDetail()
    const gate = deferred()
    server.use(
      http.post(`/api/todos/${callBack.id}/complete`, async () => {
        await gate.promise
        return HttpResponse.json({ ...callBack, isDone: true })
      }),
    )
    screen.getByRole('checkbox', { name: 'Call back' }).focus()
    await user.keyboard(' ')
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Call back' })).toBeDisabled())
    // jsdom keeps focus on a disabled control; browsers drop it. Mimic the browser.
    dropFocus(screen.getByRole('checkbox', { name: 'Call back' }))
    const other = screen.getByRole('textbox', { name: 'Title' })
    other.focus()
    expect(other).toHaveFocus()

    gate.resolve()

    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Call back' })).toBeChecked())
    expect(other).toHaveFocus()
  })
})
