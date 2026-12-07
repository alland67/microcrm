import { Link, useParams } from 'react-router'
import { ErrorAlert } from '../../components/ErrorAlert'
import { isNotFound } from '../../api/client'
import { ContactNotFound } from './ContactNotFound'
import { contactDisplayName } from './contactName'
import { ContactDetails } from './ContactDetails'
import { useContact } from './useContacts'
import { ContactTodosSection } from '../todos/ContactTodosSection'
import { useContactTodos } from '../todos/useTodos'
import styles from './ContactDetailPage.module.css'

export function ContactDetailPage() {
  const { id = '' } = useParams()
  const contact = useContact(id)
  const todos = useContactTodos(id, { enabled: contact.data !== undefined })

  if (isNotFound(contact.error) || isNotFound(todos.error)) return <ContactNotFound />
  if (contact.isFetching && (!contact.data || contact.isError)) {
    return (
      <p role="status" className={styles.message}>
        Loading contact…
      </p>
    )
  }
  if (contact.isError) {
    return (
      <ErrorAlert>
        <p>Couldn't load this contact.</p>
        <button type="button" onClick={() => void contact.refetch()}>
          Try again
        </button>
      </ErrorAlert>
    )
  }
  if (!contact.data) return null

  return (
    <>
      <h1>{contactDisplayName(contact.data)}</h1>
      <ContactDetails contact={contact.data} />
      <Link to={`/contacts/${encodeURIComponent(id)}/edit`}>Edit</Link>
      <button type="button">Delete contact</button>
      <ContactTodosSection contactId={id} todos={todos} />
    </>
  )
}
