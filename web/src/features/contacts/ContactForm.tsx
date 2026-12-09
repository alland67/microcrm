import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router'
import { ErrorAlert } from '../../components/ErrorAlert'
import fieldErrorStyles from '../../components/FieldError.module.css'
import {
  CONTACT_FORM_FIELDS,
  validateContactField,
  validateContactForm,
  type ContactFieldErrors,
  type ContactFormField,
  type ContactFormValues,
} from './contactFormRules'
import { CONTACT_GONE_MESSAGE, type ContactFormServerErrors } from './contactFormErrors'
import styles from './ContactForm.module.css'

type ContactFormProps = {
  isSaving: boolean
  /** From the latest attempt; null while pending or before any attempt. */
  serverErrors: ContactFormServerErrors | null
  /** Only called when client validation passes. */
  onSubmit: (values: ContactFormValues) => void
  /** Cancel link target. */
  cancelTo: string
  /** Read once, on mount; later changes are ignored so a refetch never resets the form. */
  initialValues?: ContactFormValues
}

const LABELS: Record<ContactFormField, string> = {
  firstName: 'First name',
  lastName: 'Last name',
  email: 'Email',
  phone: 'Phone',
  company: 'Company',
  notes: 'Notes',
}

const EMPTY_VALUES: ContactFormValues = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  company: '',
  notes: '',
}

export function ContactForm({
  isSaving,
  serverErrors,
  onSubmit,
  cancelTo,
  initialValues = EMPTY_VALUES,
}: ContactFormProps) {
  const [values, setValues] = useState<ContactFormValues>(initialValues)
  const [errors, setErrors] = useState<ContactFieldErrors>({})
  // Fields are only re-checked as they change once a submit has failed.
  const [hasFailedSubmit, setHasFailedSubmit] = useState(false)

  // A new object per blocked submit, so a repeat submit focuses again. The effect runs after
  // the render that shows the errors, so the field is already invalid when focus arrives.
  const [focusRequest, setFocusRequest] = useState<{ field: ContactFormField } | null>(null)
  const fieldRefs = useRef<Partial<Record<ContactFormField, HTMLElement | null>>>({})

  useEffect(() => {
    if (focusRequest) {
      fieldRefs.current[focusRequest.field]?.focus()
    }
  }, [focusRequest])

  // Server fields whose error the owner has since edited away. Reset when a new attempt's errors arrive;
  // done during render (not an effect) so the errors never show with stale state.
  const [dismissed, setDismissed] = useState<ReadonlySet<ContactFormField>>(new Set())
  // Set on every submit: the previous attempt's server errors (fields and alert) are hidden until new ones arrive.
  const [serverHidden, setServerHidden] = useState(false)
  const [seenServerErrors, setSeenServerErrors] = useState(serverErrors)
  if (seenServerErrors !== serverErrors) {
    setSeenServerErrors(serverErrors)
    setDismissed(new Set())
    setServerHidden(false)
    if (serverErrors) {
      setHasFailedSubmit(true)
      const first = CONTACT_FORM_FIELDS.find((field) => serverErrors.fields[field])
      if (first) setFocusRequest({ field: first })
    }
  }

  function handleChange(field: ContactFormField, value: string) {
    setValues((current) => ({ ...current, [field]: value }))
    setDismissed((current) => new Set(current).add(field))
    if (hasFailedSubmit) {
      setErrors((current) => ({ ...current, [field]: validateContactField(field, value) }))
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (isSaving) return
    setServerHidden(true)
    const found = validateContactForm(values)
    setErrors(found)
    const firstInvalid = CONTACT_FORM_FIELDS.find((field) => found[field])
    if (firstInvalid) {
      setHasFailedSubmit(true)
      setFocusRequest({ field: firstInvalid })
      return
    }
    onSubmit(values)
  }

  return (
    <form className={styles.form} noValidate onSubmit={handleSubmit}>
      {CONTACT_FORM_FIELDS.map((field) => {
        const id = `contact-${field}`
        const errorId = `${id}-error`
        const serverError =
          serverHidden || dismissed.has(field) ? undefined : serverErrors?.fields[field]
        const error = serverError ?? errors[field]
        const common = {
          id,
          ref: (element: HTMLElement | null) => {
            fieldRefs.current[field] = element
          },
          value: values[field],
          onChange: (e: { target: { value: string } }) => handleChange(field, e.target.value),
          'aria-required': field === 'firstName' ? true : undefined,
          'aria-invalid': error ? true : undefined,
          'aria-describedby': error ? errorId : undefined,
        }
        return (
          <div key={field} className={styles.field}>
            <label htmlFor={id}>
              {LABELS[field]}
              {field === 'firstName' && (
                <span aria-hidden="true" className={styles.required}>
                  {' *'}
                </span>
              )}
            </label>
            {field === 'notes' ? (
              <textarea rows={5} {...common} />
            ) : (
              <input type={field === 'email' ? 'email' : 'text'} {...common} />
            )}
            {error && (
              <p id={errorId} className={fieldErrorStyles.fieldError}>
                {error}
              </p>
            )}
          </div>
        )
      })}
      {!serverHidden && serverErrors && serverErrors.form.length > 0 && (
        <ErrorAlert>
          {serverErrors.form.map((message, index) => (
            <p key={index}>{message}</p>
          ))}
        </ErrorAlert>
      )}
      {!serverHidden && serverErrors?.contactGone && (
        <ErrorAlert>
          <p>{CONTACT_GONE_MESSAGE}</p>
          <Link to="/contacts">Go to contacts</Link>
        </ErrorAlert>
      )}
      <div className={styles.actions}>
        <button type="submit" disabled={isSaving}>
          {isSaving ? 'Saving…' : 'Save'}
        </button>
        <Link
          to={cancelTo}
          aria-disabled={isSaving ? 'true' : undefined}
          onClick={(event) => {
            if (isSaving) event.preventDefault()
          }}
        >
          Cancel
        </Link>
      </div>
    </form>
  )
}
