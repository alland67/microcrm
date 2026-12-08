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

/** GETs omit the to-do once the action POST has answered 404, like a server that deleted it. */
function serveGoneAfter404(
  contact: { id: string },
  todos: Todo[],
  gone: Todo,
  action: 'complete' | 'reopen',
  gate?: { promise: Promise<unknown> },
) {
  let deleted = false
  server.use(
    http.get(`/api/contacts/${contact.id}/todos`, () =>
      HttpResponse.json(todosPage(deleted ? todos.filter((t) => t.id !== gone.id) : todos)),
    ),
    http.post(`/api/todos/${gone.id}/${action}`, async () => {
      if (gate) await gate.promise
      deleted = true
      return problemJson(404)
    }),
  )
}

describe('ContactTodosSection: to-do gone and unexpected failure', () => {
  it('shows the no-longer-exists alert, refetches and drops the to-do when complete answers 404 [AC-035]', async () => {
    const { contact, callBack, invoice, user } = await renderDetail()
    serveGoneAfter404(contact, [callBack, invoice], callBack, 'complete')
    const requests = recordRequests()

    await user.click(screen.getByRole('checkbox', { name: 'Call back' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('This to-do no longer exists.')
    await waitFor(() => expect(todosGets(requests, contact.id)).toHaveLength(1))
    await waitFor(() =>
      expect(screen.queryByRole('checkbox', { name: 'Call back' })).not.toBeInTheDocument(),
    )
    expect(screen.getByRole('alert')).toHaveTextContent('This to-do no longer exists.')
  })

  it('shows the no-longer-exists alert, refetches and drops the to-do when reopen answers 404 [AC-035]', async () => {
    const { contact, callBack, invoice, user } = await renderDetail()
    serveGoneAfter404(contact, [callBack, invoice], invoice, 'reopen')
    const requests = recordRequests()

    await user.click(screen.getByRole('checkbox', { name: 'Send invoice' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('This to-do no longer exists.')
    await waitFor(() => expect(todosGets(requests, contact.id)).toHaveLength(1))
    await waitFor(() =>
      expect(screen.queryByRole('checkbox', { name: 'Send invoice' })).not.toBeInTheDocument(),
    )
    expect(screen.getByRole('alert')).toHaveTextContent('This to-do no longer exists.')
  })

  it('moves focus to the 404 alert after a keyboard toggle and keeps it after the refetch [AC-035]', async () => {
    const { contact, callBack, invoice, user } = await renderDetail()
    const gate = deferred()
    serveGoneAfter404(contact, [callBack, invoice], callBack, 'complete', gate)
    const requests = recordRequests()
    screen.getByRole('checkbox', { name: 'Call back' }).focus()
    await user.keyboard(' ')
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Call back' })).toBeDisabled())
    // jsdom keeps focus on a disabled control; browsers drop it. Mimic the browser.
    dropFocus(screen.getByRole('checkbox', { name: 'Call back' }))
    expect(document.body).toHaveFocus()

    gate.resolve()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('This to-do no longer exists.')
    expect(alert).toHaveAttribute('tabindex', '-1')
    await waitFor(() => expect(alert).toHaveFocus())
    await waitFor(() => expect(todosGets(requests, contact.id)).toHaveLength(1))
    await waitFor(() =>
      expect(screen.queryByRole('checkbox', { name: 'Call back' })).not.toBeInTheDocument(),
    )
    expect(screen.getByRole('alert')).toHaveFocus()
  })

  it('shows the try-again alert and an unchecked, enabled checkbox when complete answers 500 [AC-036]', async () => {
    const { callBack, user } = await renderDetail()
    server.use(http.post(`/api/todos/${callBack.id}/complete`, () => problemJson(500)))

    await user.click(screen.getByRole('checkbox', { name: 'Call back' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      `Couldn't update "Call back". Try again.`,
    )
    expect(screen.getByRole('checkbox', { name: 'Call back' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Call back' })).toBeEnabled()
  })

  it('shows the try-again alert and an unchecked, enabled checkbox on a network error [AC-036]', async () => {
    const { callBack, user } = await renderDetail()
    server.use(http.post(`/api/todos/${callBack.id}/complete`, () => HttpResponse.error()))

    await user.click(screen.getByRole('checkbox', { name: 'Call back' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      `Couldn't update "Call back". Try again.`,
    )
    expect(screen.getByRole('checkbox', { name: 'Call back' })).not.toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Call back' })).toBeEnabled()
  })

  it('removes the alert and checks the box when ticking again succeeds after a failure [AC-036]', async () => {
    const { callBack, user } = await renderDetail()
    let calls = 0
    server.use(
      http.post(`/api/todos/${callBack.id}/complete`, () => {
        calls += 1
        return calls === 1
          ? problemJson(500)
          : HttpResponse.json({
              ...callBack,
              isDone: true,
              completedAt: '2026-01-03T09:00:00+00:00',
            })
      }),
    )
    await user.click(screen.getByRole('checkbox', { name: 'Call back' }))
    await screen.findByRole('alert')

    await user.click(screen.getByRole('checkbox', { name: 'Call back' }))

    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Call back' })).toBeChecked())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('ContactTodosSection: alert lifecycle and focus ownership', () => {
  it('moves focus to the alert again when a second to-do answers 404 [AC-035]', async () => {
    const { contact, callBack, invoice, user } = await renderDetail()
    const gate = deferred()
    const firstGate = deferred()
    const deleted = new Set<string>()
    server.use(
      http.get(`/api/contacts/${contact.id}/todos`, () =>
        HttpResponse.json(todosPage([callBack, invoice].filter((t) => !deleted.has(t.id)))),
      ),
      http.post(`/api/todos/${callBack.id}/complete`, async () => {
        await firstGate.promise
        deleted.add(callBack.id)
        return problemJson(404)
      }),
      http.post(`/api/todos/${invoice.id}/reopen`, async () => {
        await gate.promise
        deleted.add(invoice.id)
        return problemJson(404)
      }),
    )
    screen.getByRole('checkbox', { name: 'Call back' }).focus()
    await user.keyboard(' ')
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Call back' })).toBeDisabled())
    // jsdom keeps focus on a disabled control; browsers drop it. Mimic the browser.
    dropFocus(screen.getByRole('checkbox', { name: 'Call back' }))
    firstGate.resolve()
    const first = await screen.findByRole('alert')
    await waitFor(() => expect(first).toHaveFocus())
    await waitFor(() =>
      expect(screen.queryByRole('checkbox', { name: 'Call back' })).not.toBeInTheDocument(),
    )

    screen.getByRole('checkbox', { name: 'Send invoice' }).focus()
    await user.keyboard(' ')
    await waitFor(() =>
      expect(screen.getByRole('checkbox', { name: 'Send invoice' })).toBeDisabled(),
    )
    // jsdom keeps focus on a disabled control; browsers drop it. Mimic the browser.
    dropFocus(screen.getByRole('checkbox', { name: 'Send invoice' }))
    expect(document.body).toHaveFocus()
    // Starting the second toggle clears the earlier alert, so the next one is freshly shown.
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())

    gate.resolve()

    const second = await screen.findByRole('alert')
    expect(second).toHaveTextContent('This to-do no longer exists.')
    await waitFor(() => expect(second).toHaveFocus())
  })

  it('removes the alert while a retry is pending and shows it again when the retry fails [AC-036]', async () => {
    const { callBack, user } = await renderDetail()
    const gate = deferred()
    let calls = 0
    server.use(
      http.post(`/api/todos/${callBack.id}/complete`, async () => {
        calls += 1
        if (calls === 2) await gate.promise
        return problemJson(500)
      }),
    )
    await user.click(screen.getByRole('checkbox', { name: 'Call back' }))
    await screen.findByRole('alert')

    await user.click(screen.getByRole('checkbox', { name: 'Call back' }))

    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Call back' })).toBeDisabled())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    gate.resolve()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      `Couldn't update "Call back". Try again.`,
    )
  })

  it('does not pull focus to the 404 alert when the owner moved it elsewhere while pending [AC-035]', async () => {
    const { contact, callBack, invoice, user } = await renderDetail()
    const gate = deferred()
    serveGoneAfter404(contact, [callBack, invoice], callBack, 'complete', gate)
    screen.getByRole('checkbox', { name: 'Call back' }).focus()
    await user.keyboard(' ')
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Call back' })).toBeDisabled())
    // jsdom keeps focus on a disabled control; browsers drop it. Mimic the browser.
    dropFocus(screen.getByRole('checkbox', { name: 'Call back' }))
    const other = screen.getByRole('textbox', { name: 'Title' })
    other.focus()
    expect(other).toHaveFocus()

    gate.resolve()

    expect(await screen.findByRole('alert')).toHaveTextContent('This to-do no longer exists.')
    await waitFor(() =>
      expect(screen.queryByRole('checkbox', { name: 'Call back' })).not.toBeInTheDocument(),
    )
    expect(other).toHaveFocus()
  })
})
