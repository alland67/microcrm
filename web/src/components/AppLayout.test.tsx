import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from '../App'
import { renderWithProviders } from '../test/renderWithProviders'

const NOTICE = 'Contact "Ada Lovelace" created.'

function region() {
  return screen.getByRole('status', { name: 'Notifications' })
}

describe('AppLayout: the Notifications region', () => {
  it('shows a well-formed notice in the Notifications region [AC-004]', async () => {
    renderWithProviders(<App />, { route: '/contacts', routeState: { notice: NOTICE } })

    await screen.findByRole('heading', { level: 1, name: 'Contacts' })
    expect(within(region()).getByText(NOTICE)).toBeInTheDocument()
    expect(within(screen.getByRole('main')).queryByText(NOTICE)).not.toBeInTheDocument()
  })

  it.each([
    ['a string', 'Contact created'],
    ['a number', 42],
    ['null', null],
    ['an empty object', {}],
    ['an array', ['Ada']],
    ['a non-string notice', { notice: 5 }],
    ['a null notice', { notice: null }],
    ['an object notice', { notice: { first: 'Ada' } }],
    ['an empty-string notice', { notice: '' }],
  ])(
    'leaves the region empty and still renders the list for %s as state [AC-004]',
    async (_label, state) => {
      renderWithProviders(<App />, { route: '/contacts', routeState: state })

      expect(await screen.findByText('No contacts yet.', { exact: false })).toBeInTheDocument()
      expect(screen.getByRole('heading', { level: 1, name: 'Contacts' })).toBeInTheDocument()
      expect(region()).toBeEmptyDOMElement()
    },
  )

  it('clears the notice when the New contact link is followed [AC-005]', async () => {
    const { user, getLocation } = renderWithProviders(<App />, {
      route: '/contacts',
      routeState: { notice: NOTICE },
    })
    await user.click(await screen.findByRole('link', { name: 'New contact' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'New contact' }),
    ).toBeInTheDocument()
    expect(getLocation().pathname).toBe('/contacts/new')
    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument()
    expect(region()).toBeEmptyDOMElement()
  })

  it('clears the notice when the Contacts nav link is followed from another page [AC-005]', async () => {
    const { user, getLocation } = renderWithProviders(<App />, {
      route: '/contacts/new',
      routeState: { notice: NOTICE },
    })
    expect(await screen.findByText(NOTICE)).toBeInTheDocument()

    await user.click(
      within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', {
        name: 'Contacts',
      }),
    )

    expect(await screen.findByRole('heading', { level: 1, name: 'Contacts' })).toBeInTheDocument()
    expect(getLocation().pathname).toBe('/contacts')
    expect(screen.queryByText(NOTICE)).not.toBeInTheDocument()
    expect(region()).toBeEmptyDOMElement()
  })
})
