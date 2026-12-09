import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { isNotFound } from '../../api/client'
import { contactLoadState } from './ContactLoadState'
import { contactDisplayName } from './contactName'
import { DeleteContactDialog } from './DeleteContactDialog'
import { ContactDetails } from './ContactDetails'
import { useContact } from './useContacts'
import { ContactTodosSection } from '../todos/ContactTodosSection'
import { useContactTodos } from '../todos/useTodos'

export function ContactDetailPage() {
  const { id = '' } = useParams()
  const contact = useContact(id)
  const [deleting, setDeleting] = useState(false)
  const todos = useContactTodos(id, { enabled: contact.data !== undefined })

  const loadState = contactLoadState(contact, isNotFound(todos.error))
  if (loadState || !contact.data) {
    // The dialog belongs to the loaded page: leaving that state closes it, so it can't reopen later.
    if (deleting) setDeleting(false)
    return loadState ?? null
  }

  return (
    <>
      <h1>{contactDisplayName(contact.data)}</h1>
      <ContactDetails contact={contact.data} />
      <Link to={`/contacts/${encodeURIComponent(id)}/edit`}>Edit</Link>
      <button type="button" onClick={() => setDeleting(true)}>
        Delete contact
      </button>
      <ContactTodosSection contactId={id} todos={todos} />
      {deleting && (
        <DeleteContactDialog contact={contact.data} onClose={() => setDeleting(false)} />
      )}
    </>
  )
}
