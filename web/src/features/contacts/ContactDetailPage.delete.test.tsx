import { act, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, onTestFinished } from 'vitest'
import { App } from '../../App'
import { serveContact } from '../../test/msw/contactHandlers'
import { aContact } from '../../test/msw/fixtures'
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
