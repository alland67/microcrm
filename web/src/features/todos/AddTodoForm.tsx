import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router'
import { ErrorAlert } from '../../components/ErrorAlert'
import fieldErrorStyles from '../../components/FieldError.module.css'
import { useNoticeHere } from '../../lib/useNoticeHere'
import {
  TODO_FORM_FIELDS,
  toCreateTodoRequest,
  validateTodoField,
  validateTodoForm,
  type TodoFieldErrors,
  type TodoFormField,
  type TodoFormValues,
} from './todoFormRules'
import { CONTACT_GONE_MESSAGE, toTodoFormErrors, type TodoFormServerErrors } from './todoFormErrors'
import { todoAddedNotice } from './todoText'
import { useCreateTodo } from './useTodos'
import styles from './AddTodoForm.module.css'

const LABELS: Record<TodoFormField, string> = { title: 'Title', dueDate: 'Due date' }

const EMPTY_VALUES: TodoFormValues = { title: '', dueDate: '' }

export function AddTodoForm({ contactId }: { contactId: string }) {
  const createTodo = useCreateTodo(contactId)
  const showNotice = useNoticeHere()
  const [values, setValues] = useState<TodoFormValues>(EMPTY_VALUES)
  const [errors, setErrors] = useState<TodoFieldErrors>({})
  // Fields are only re-checked as they change once a submit has failed.
  const [hasFailedSubmit, setHasFailedSubmit] = useState(false)
  // The last failed attempt's server errors; cleared when a new attempt starts.
  const [serverErrors, setServerErrors] = useState<TodoFormServerErrors | null>(null)
  // A new object per blocked submit, so a repeat submit focuses again.
  const [focusRequest, setFocusRequest] = useState<{ field: TodoFormField } | null>(null)
  const fieldRefs = useRef<Partial<Record<TodoFormField, HTMLInputElement | null>>>({})

  useEffect(() => {
    if (focusRequest) fieldRefs.current[focusRequest.field]?.focus()
  }, [focusRequest])

  function badInput(): boolean {
    return fieldRefs.current.dueDate?.validity.badInput ?? false
  }

  function handleChange(field: TodoFormField, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
    // Editing a field drops the server's message for it.
    setServerErrors((current) =>
      current?.fields[field]
        ? { ...current, fields: { ...current.fields, [field]: undefined } }
        : current,
    )
    if (hasFailedSubmit) {
      const dueDateBadInput = field === 'dueDate' && badInput()
      setErrors((current) => ({
        ...current,
        [field]: validateTodoField(field, value, dueDateBadInput),
      }))
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setServerErrors(null)
    const found = validateTodoForm(values, badInput())
    setErrors(found)
    const firstInvalid = TODO_FORM_FIELDS.find((field) => found[field])
    if (firstInvalid) {
      setHasFailedSubmit(true)
      setFocusRequest({ field: firstInvalid })
    }
    // The disabled button already blocks a second submit; this guard is defensive.
    if (firstInvalid || createTodo.isPending) return
    createTodo.mutate(toCreateTodoRequest(values, contactId), {
      onSuccess: (created) => {
        setValues(EMPTY_VALUES)
        setErrors({})
        setHasFailedSubmit(false)
        setFocusRequest({ field: 'title' })
        showNotice(todoAddedNotice(created.title))
      },
      onError: (error) => {
        const mapped = toTodoFormErrors(error)
        // Like a blocked submit: from here on, fields are re-checked as they change.
        setHasFailedSubmit(true)
        setServerErrors(mapped)
        const first = TODO_FORM_FIELDS.find((field) => mapped.fields[field])
        if (first) setFocusRequest({ field: first })
      },
    })
  }

  return (
    <form aria-label="Add a to-do" className={styles.form} noValidate onSubmit={handleSubmit}>
      {TODO_FORM_FIELDS.map((field) => {
        const id = `todo-${field}`
        const errorId = `${id}-error`
        const error = serverErrors?.fields[field] ?? errors[field]
        return (
          <div key={field} className={styles.field}>
            <label htmlFor={id}>
              {LABELS[field]}
              {field === 'title' && (
                <span aria-hidden="true" className={styles.required}>
                  {' *'}
                </span>
              )}
            </label>
            <input
              id={id}
              ref={(element) => {
                fieldRefs.current[field] = element
              }}
              type={field === 'title' ? 'text' : 'date'}
              value={values[field]}
              onChange={(e) => handleChange(field, e.target.value)}
              aria-required={field === 'title' ? true : undefined}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
            />
            {error && (
              <p id={errorId} className={fieldErrorStyles.fieldError}>
                {error}
              </p>
            )}
          </div>
        )
      })}
      {serverErrors?.contactGone && (
        <ErrorAlert>
          <p>{CONTACT_GONE_MESSAGE}</p>
          <Link to="/contacts">Go to contacts</Link>
        </ErrorAlert>
      )}
      {serverErrors && serverErrors.form.length > 0 && (
        <ErrorAlert>
          {serverErrors.form.map((message, index) => (
            <p key={index}>{message}</p>
          ))}
        </ErrorAlert>
      )}
      <div>
        <button type="submit" disabled={createTodo.isPending}>
          {createTodo.isPending ? 'Adding…' : 'Add to-do'}
        </button>
      </div>
    </form>
  )
}
