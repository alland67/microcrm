import { useNavigate, useParams } from 'react-router'
import { ContactForm } from './ContactForm'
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

  // Data first: once loaded, the form stays mounted even if a background refetch fails.
  if (!contact.data) return contactLoadState(contact)

  return (
    <>
      <h1>Edit contact</h1>
      <ContactForm
        initialValues={toContactFormValues(contact.data)}
        isSaving={updateContact.isPending}
        serverErrors={null}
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
