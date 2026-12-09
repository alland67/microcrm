import { describe, expect, it } from 'vitest'
import { dueText, todoCountText } from './todoText'

describe('todoCountText', () => {
  it.each([
    [3, 3, '3 to-dos'],
    [1, 1, '1 to-do'],
    [0, 0, '0 to-dos'],
    [100, 150, 'Showing 100 of 150 to-dos.'],
  ])('todoCountText(%i, %i) is %j [AC-014]', (shown, total, expected) => {
    expect(todoCountText(shown, total)).toBe(expected)
  })
})

describe('dueText', () => {
  it('prefixes the due date string with Due, unchanged [AC-013]', () => {
    expect(dueText('2026-03-01')).toBe('Due 2026-03-01')
  })

  it('is null when there is no due date [AC-013]', () => {
    expect(dueText(null)).toBeNull()
  })
})
