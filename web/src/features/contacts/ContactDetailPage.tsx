import { Link, useParams } from 'react-router'
import { contactDisplayName } from './contactName'
import { ContactDetails } from './ContactDetails'
import { useContact } from './useContacts'
import styles from './ContactDetailPage.module.css'

export function ContactDetailPage() {
  const { id = '' } = useParams()
  const contact = useContact(id)

  if (contact.isFetching && (!contact.data || contact.isError)) {
    return (
      <p role="status" className={styles.message}>
        Loading contact…
      </p>
    )
  }
  if (!contact.data) return null

  return (
    <>
      <h1>{contactDisplayName(contact.data)}</h1>
      <ContactDetails contact={contact.data} />
      <Link to={`/contacts/${encodeURIComponent(id)}/edit`}>Edit</Link>
      <button type="button">Delete contact</button>
    </>
  )
}
