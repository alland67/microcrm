import { describe, expect, it } from 'vitest'
import { isValidDateOnly, toCreateTodoRequest, validateTodoForm } from './todoFormRules'

const REQUIRED = 'Required.'
const INVALID_DATE = 'Must be a valid date in YYYY-MM-DD format.'
const TOO_LONG = 'Must be 200 characters or fewer.'

describe('validateTodoForm: title', () => {
  it.each([
    ['empty', ''],
    ['spaces only', '   '],
  ])('rejects a %s title as Required. [AC-021]', (_label, title) => {
    expect(validateTodoForm({ title, dueDate: '' }, false)).toEqual({ title: REQUIRED })
  })

  it('accepts a title of exactly 200 characters [AC-022]', () => {
    expect(validateTodoForm({ title: 'x'.repeat(200), dueDate: '' }, false)).toEqual({})
  })

  it('accepts 200 characters with surrounding spaces, because length counts the trimmed value [AC-022]', () => {
    expect(validateTodoForm({ title: `  ${'x'.repeat(200)}  `, dueDate: '' }, false)).toEqual({})
  })

  it('rejects 201 characters after trimming with the max-length message [AC-022]', () => {
    expect(validateTodoForm({ title: 'x'.repeat(201), dueDate: '' }, false)).toEqual({
      title: TOO_LONG,
    })
    expect(validateTodoForm({ title: ` ${'x'.repeat(201)} `, dueDate: '' }, false)).toEqual({
      title: TOO_LONG,
    })
  })
})

describe('isValidDateOnly', () => {
  it.each(['2026-03-01', '2024-02-29', '2000-02-29', '0001-01-01', '9999-12-31'])(
    'accepts %s [AC-023]',
    (value) => {
      expect(isValidDateOnly(value)).toBe(true)
    },
  )

  it.each([
    '2026-02-29',
    '1900-02-29',
    '2026-13-01',
    '2026-00-10',
    '2026-04-31',
    '0000-01-01',
    '2026-3-1',
    '20260301',
    '2026/03/01',
    '2026-03-01T00:00',
    ' 2026-03-01x',
    'abcd-ef-gh',
    '2026-03-00',
    '2026-06-31',
    '2026-09-31',
    '2026-11-31',
    '12026-03-01',
    'x2026-03-01',
  ])('rejects %j [AC-023]', (value) => {
    expect(isValidDateOnly(value)).toBe(false)
  })
})

describe('validateTodoForm: due date', () => {
  it('accepts a blank due date when the browser holds no partial entry [AC-023]', () => {
    expect(validateTodoForm({ title: 'Call', dueDate: '' }, false)).toEqual({})
  })

  it('rejects a blank due date when the browser reports an incomplete entry (badInput) [AC-023]', () => {
    expect(validateTodoForm({ title: 'Call', dueDate: '' }, true)).toEqual({
      dueDate: INVALID_DATE,
    })
  })

  it('rejects a calendar-impossible date [AC-023]', () => {
    expect(validateTodoForm({ title: 'Call', dueDate: '2026-02-30' }, false)).toEqual({
      dueDate: INVALID_DATE,
    })
  })

  it('accepts a valid date [AC-023]', () => {
    expect(validateTodoForm({ title: 'Call', dueDate: '2026-03-01' }, false)).toEqual({})
  })

  it('reports both errors when both fields are invalid [AC-023]', () => {
    expect(validateTodoForm({ title: '', dueDate: '2026-02-30' }, false)).toEqual({
      title: REQUIRED,
      dueDate: INVALID_DATE,
    })
  })
})

describe('toCreateTodoRequest', () => {
  const contactId = '0190a1b2-c3d4-7e5f-8a6b-abcdef012345'

  it('trims the title, sends notes as null and passes the due date and contact id [AC-024]', () => {
    expect(
      toCreateTodoRequest({ title: '  Call back ', dueDate: '2026-03-01' }, contactId),
    ).toEqual({ title: 'Call back', notes: null, dueDate: '2026-03-01', contactId })
  })

  it.each([
    ['empty', ''],
    ['spaces only', '   '],
  ])('sends dueDate null when the due date is %s [AC-024]', (_label, dueDate) => {
    expect(toCreateTodoRequest({ title: 'Call back', dueDate }, contactId)).toEqual({
      title: 'Call back',
      notes: null,
      dueDate: null,
      contactId,
    })
  })
})
