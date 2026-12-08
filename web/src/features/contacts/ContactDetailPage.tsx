import { Link, useParams } from 'react-router'
import { isNotFound } from '../../api/client'
import { contactLoadState } from './ContactLoadState'
import { contactDisplayName } from './contactName'
import { ContactDetails } from './ContactDetails'
import { useContact } from './useContacts'
import { ContactTodosSection } from '../todos/ContactTodosSection'
import { useContactTodos } from '../todos/useTodos'

export function ContactDetailPage() {
  const { id = '' } = useParams()
  const contact = useContact(id)
  const todos = useContactTodos(id, { enabled: contact.data !== undefined })

  const loadState = contactLoadState(contact, isNotFound(todos.error))
  if (loadState) return loadState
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
