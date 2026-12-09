import { describe, expect, it } from 'vitest'
import { ApiError } from '../../api/client'
import { ADD_TODO_FAILED_MESSAGE, CONTACT_GONE_MESSAGE, toTodoFormErrors } from './todoFormErrors'

function validation(errors: Record<string, string[]>) {
  return new ApiError({
    kind: 'validation',
    status: 400,
    problem: { status: 400, errors },
    fieldErrors: errors,
  })
}

function unexpected(status: number | null) {
  return new ApiError({ kind: 'unexpected', status, problem: null })
}

describe('toTodoFormErrors: constants', () => {
  it('uses the fixed messages from the plan [AC-028, AC-029]', () => {
    expect(ADD_TODO_FAILED_MESSAGE).toBe("The to-do couldn't be added. Try again.")
    expect(CONTACT_GONE_MESSAGE).toBe('This contact no longer exists.')
  })
})

describe('toTodoFormErrors: validation', () => {
  it('puts title and dueDate messages under their fields verbatim [AC-027]', () => {
    const result = toTodoFormErrors(
      validation({
        title: ['Must be 200 characters or fewer.'],
        dueDate: ['Must be a valid date in YYYY-MM-DD format.'],
      }),
    )

    expect(result.fields).toEqual({
      title: 'Must be 200 characters or fewer.',
      dueDate: 'Must be a valid date in YYYY-MM-DD format.',
    })
    expect(result.form).toEqual([])
    expect(result.contactGone).toBeUndefined()
  })

  it('joins two messages for one field with a single space [AC-027]', () => {
    const result = toTodoFormErrors(validation({ title: ['First problem.', 'Second problem.'] }))

    expect(result.fields).toEqual({ title: 'First problem. Second problem.' })
    expect(result.form).toEqual([])
  })

  it('puts a notes message in the form-level list verbatim [AC-027]', () => {
    const result = toTodoFormErrors(validation({ notes: ['Something odd.'] }))

    expect(result.fields).toEqual({})
    expect(result.form).toEqual(['Something odd.'])
  })

  it('puts an unknown key in the form-level list verbatim [AC-027]', () => {
    const result = toTodoFormErrors(validation({ mystery: ['Odd one.', 'Another.'] }))

    expect(result.fields).toEqual({})
    expect(result.form).toEqual(['Odd one.', 'Another.'])
  })

  it('flags contactGone for a contactId key and shows its message nowhere [AC-028]', () => {
    const message = 'Must refer to an existing contact.'

    const result = toTodoFormErrors(validation({ contactId: [message] }))

    expect(result.contactGone).toBe(true)
    expect(result.fields).toEqual({})
    expect(JSON.stringify(result)).not.toContain(message)
  })

  it('keeps other messages when a contactId key is also present [AC-027, AC-028]', () => {
    const result = toTodoFormErrors(
      validation({ contactId: ['Must refer to an existing contact.'], title: ['Required.'] }),
    )

    expect(result.contactGone).toBe(true)
    expect(result.fields).toEqual({ title: 'Required.' })
    expect(JSON.stringify(result)).not.toContain('Must refer to an existing contact.')
  })
})

describe('toTodoFormErrors: unexpected failures', () => {
  it.each([
    ['a 500', unexpected(500)],
    ['a network failure', unexpected(null)],
    ['a 400 without errors', unexpected(400)],
    ['a plain Error', new Error('boom')],
    ['a non-error value', 'boom'],
  ])('maps %s to the generic message [AC-029]', (_label, error) => {
    const result = toTodoFormErrors(error)

    expect(result).toEqual({ fields: {}, form: [ADD_TODO_FAILED_MESSAGE] })
  })
})
