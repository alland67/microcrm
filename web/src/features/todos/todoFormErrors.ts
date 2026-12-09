import { ApiError } from '../../api/client'
import { TODO_FORM_FIELDS, type TodoFieldErrors, type TodoFormField } from './todoFormRules'

export type TodoFormServerErrors = {
  fields: TodoFieldErrors
  form: string[]
  /** The API rejected the contact id: the contact was deleted while the page was open. */
  contactGone?: true
}

export const ADD_TODO_FAILED_MESSAGE = "The to-do couldn't be added. Try again."
export const CONTACT_GONE_MESSAGE = 'This contact no longer exists.'

function isTodoFormField(key: string): key is TodoFormField {
  return (TODO_FORM_FIELDS as readonly string[]).includes(key)
}

/** Maps a failed create to what the form shows. Anything unexpected gets the generic message. */
export function toTodoFormErrors(error: unknown): TodoFormServerErrors {
  if (!(error instanceof ApiError) || error.kind !== 'validation') {
    return { fields: {}, form: [ADD_TODO_FAILED_MESSAGE] }
  }
  const result: TodoFormServerErrors = { fields: {}, form: [] }
  for (const [key, messages] of Object.entries(error.fieldErrors)) {
    if (key === 'contactId') {
      result.contactGone = true
    } else if (isTodoFormField(key)) {
      result.fields[key] = messages.join(' ')
    } else {
      result.form.push(...messages)
    }
  }
  return result
}
