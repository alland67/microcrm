import type { ReactNode } from 'react'
import type { UseQueryResult } from '@tanstack/react-query'
import { isNotFound } from '../../api/client'
import type { Contact } from '../../api/types'
import { ErrorAlert } from '../../components/ErrorAlert'
import { ContactNotFound } from './ContactNotFound'
import styles from './ContactLoadState.module.css'

/**
 * What a contact page shows instead of its content: not found, loading, or the load error with
 * Try again. Null once the contact is loaded. `alsoNotFound` lets a page add its own 404 source.
 */
export function contactLoadState(
  contact: UseQueryResult<Contact, Error>,
  alsoNotFound = false,
): ReactNode {
  if (isNotFound(contact.error) || alsoNotFound) return <ContactNotFound />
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
  return null
}
