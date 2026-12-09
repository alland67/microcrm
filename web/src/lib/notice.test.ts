import { describe, expect, it } from 'vitest'
import { noticeState, readNotice } from './notice'

describe('noticeState', () => {
  it('wraps the text as { notice } [AC-004]', () => {
    expect(noticeState('x')).toEqual({ notice: 'x' })
  })
})

describe('readNotice', () => {
  it('returns the text of well-formed state [AC-004]', () => {
    expect(readNotice({ notice: 'Hi.' })).toBe('Hi.')
  })

  it('round-trips through noticeState [AC-004]', () => {
    expect(readNotice(noticeState('Contact "Ada" created.'))).toBe('Contact "Ada" created.')
  })

  it.each([
    ['a string', 'Hi.'],
    ['a number', 42],
    ['null', null],
    ['undefined', undefined],
    ['an empty object', {}],
    ['an array', ['Hi.']],
    ['a numeric notice', { notice: 5 }],
    ['a null notice', { notice: null }],
    ['an object notice', { notice: { a: 1 } }],
    ['an empty-string notice', { notice: '' }],
  ])('returns null for %s [AC-004]', (_label, state) => {
    expect(readNotice(state)).toBeNull()
  })
})
