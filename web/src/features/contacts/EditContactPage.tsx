import { useMemo } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ContactForm } from './ContactForm'
import { toContactFormErrors } from './contactFormErrors'
import { toContactFormValues, toUpdateContactRequest } from './contactFormRules'
import { contactLoadState } from './ContactLoadState'
import { contactDisplayName } from './contactName'
import { updatedNotice } from './contactNotices'
import { noticeState } from '../../lib/notice'
import { useContact, useUpdateContact } from './useContacts'

export function EditContactPage() {
  const { id = '' } = useParams()
  const contact = useContact(id)
  const updateContact = useUpdateContact(id)
  const navigate = useNavigate()
  const detailPath = `/contacts/${encodeURIComponent(id)}`

  const { error } = updateContact
  // Memoised: the form resets its per-attempt state when this identity changes.
  const serverErrors = useMemo(() => (error ? toContactFormErrors(error, 'update') : null), [error])

  // Data first: once loaded, the form stays mounted even if a background refetch fails.
  if (!contact.data) return contactLoadState(contact)

  return (
    <>
      <h1>Edit contact</h1>
      <ContactForm
        initialValues={toContactFormValues(contact.data)}
        isSaving={updateContact.isPending}
        serverErrors={serverErrors}
        onSubmit={(values) =>
          updateContact.mutate(toUpdateContactRequest(values), {
            onSuccess: (updated) =>
              navigate(detailPath, {
                replace: true,
                state: noticeState(updatedNotice(contactDisplayName(updated))),
              }),
          })
        }
        cancelTo={detailPath}
      />
    </>
  )
}
