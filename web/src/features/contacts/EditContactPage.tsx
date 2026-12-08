import { useParams } from 'react-router'
import { ContactForm } from './ContactForm'
import { toContactFormValues } from './contactFormRules'
import { contactLoadState } from './ContactLoadState'
import { useContact } from './useContacts'

export function EditContactPage() {
  const { id = '' } = useParams()
  const contact = useContact(id)

  // Data first: once loaded, the form stays mounted even if a background refetch fails.
  if (!contact.data) return contactLoadState(contact)

  return (
    <>
      <h1>Edit contact</h1>
      <ContactForm
        initialValues={toContactFormValues(contact.data)}
        isSaving={false}
        serverErrors={null}
        onSubmit={() => {}}
        cancelTo={`/contacts/${encodeURIComponent(id)}`}
      />
    </>
  )
}
