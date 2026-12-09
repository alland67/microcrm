import type { CreateTodoRequest } from '../../api/types'
import { INVALID_DATE, REQUIRED, maxLengthMessage } from '../../lib/validationMessages'

export type TodoFormField = 'title' | 'dueDate'

/** Fields in form order. */
export const TODO_FORM_FIELDS: readonly TodoFormField[] = ['title', 'dueDate']

/** Mirrors the API's limit. Length is in UTF-16 code units, as in .NET. */
export const TODO_TITLE_MAX = 200

export type TodoFormValues = { title: string; dueDate: string }
export type TodoFieldErrors = Partial<Record<TodoFormField, string>>

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28
  return [4, 6, 9, 11].includes(month) ? 30 : 31
}

/** A calendar date as 'YYYY-MM-DD', years 0001-9999. Checked arithmetically; never goes through Date. */
export function isValidDateOnly(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  return year >= 1 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month)
}

export function validateTodoField(
  field: TodoFormField,
  value: string,
  dueDateBadInput = false,
): string | undefined {
  const trimmed = value.trim()
  if (field === 'title') {
    if (trimmed === '') return REQUIRED
    return trimmed.length > TODO_TITLE_MAX ? maxLengthMessage(TODO_TITLE_MAX) : undefined
  }
  if (dueDateBadInput) return INVALID_DATE
  if (trimmed === '') return undefined
  return isValidDateOnly(trimmed) ? undefined : INVALID_DATE
}

/** `dueDateBadInput` is the Due date input's `validity.badInput` (an incomplete browser entry). */
export function validateTodoForm(
  values: TodoFormValues,
  dueDateBadInput: boolean,
): TodoFieldErrors {
  const errors: TodoFieldErrors = {}
  for (const field of TODO_FORM_FIELDS) {
    const error = validateTodoField(field, values[field], field === 'dueDate' && dueDateBadInput)
    if (error) errors[field] = error
  }
  return errors
}

export function toCreateTodoRequest(values: TodoFormValues, contactId: string): CreateTodoRequest {
  const dueDate = values.dueDate.trim()
  return { title: values.title.trim(), notes: null, dueDate: dueDate || null, contactId }
}
