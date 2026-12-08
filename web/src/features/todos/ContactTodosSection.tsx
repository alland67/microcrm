import { useLayoutEffect, useRef, useState } from 'react'
import type { UseQueryResult } from '@tanstack/react-query'
import type { PagedResponse, Todo } from '../../api/types'
import { ErrorAlert } from '../../components/ErrorAlert'
import { AddTodoForm } from './AddTodoForm'
import { TodoItem } from './TodoItem'
import { todoCountText } from './todoText'
import styles from './ContactTodosSection.module.css'

type TodosBodyProps = { todos: UseQueryResult<PagedResponse<Todo>, Error> }
type ContactTodosSectionProps = TodosBodyProps & { contactId: string }
type TodosBodyWithNotice = ContactTodosSectionProps & {
  onNotice: (notice: ToggleNotice | null) => void
}

type ToggleNotice = { kind: 'gone' } | { kind: 'failed'; title: string }

export function ContactTodosSection({ todos, contactId }: ContactTodosSectionProps) {
  // Section-level so it survives the to-do's item unmounting after the refetch.
  const [notice, setNotice] = useState<ToggleNotice | null>(null)
  const goneAlert = useRef<HTMLDivElement>(null)
  const isGone = notice?.kind === 'gone'
  // If the toggled checkbox lost focus (disabled while pending), move it to the alert.
  useLayoutEffect(() => {
    const active = document.activeElement
    if (isGone && (active === null || active === document.body)) goneAlert.current?.focus()
  }, [isGone])
  return (
    <section>
      <h2>To-dos</h2>
      <AddTodoForm contactId={contactId} />
      {notice?.kind === 'gone' && (
        <ErrorAlert tabIndex={-1} ref={goneAlert}>
          This to-do no longer exists.
        </ErrorAlert>
      )}
      {notice?.kind === 'failed' && (
        <ErrorAlert>Couldn't update "{notice.title}". Try again.</ErrorAlert>
      )}
      <TodosBody todos={todos} contactId={contactId} onNotice={setNotice} />
    </section>
  )
}

function TodosBody({ todos, contactId, onNotice }: TodosBodyWithNotice) {
  const page = todos.data
  if (todos.isFetching && (!page || todos.isError)) return <p role="status">Loading to-dos…</p>
  if (todos.isError) {
    return (
      <ErrorAlert>
        <p>Couldn't load to-dos.</p>
        <button type="button" onClick={() => void todos.refetch()}>
          Try again
        </button>
      </ErrorAlert>
    )
  }
  if (!page) return null
  if (page.items.length === 0) return <p>No to-dos for this contact yet.</p>
  return (
    <>
      <p className={styles.count}>{todoCountText(page.items.length, page.totalCount)}</p>
      <ul aria-label="To-dos" className={styles.list}>
        {page.items.map((todo) => (
          <TodoItem
            key={todo.id}
            todo={todo}
            contactId={contactId}
            outcome={{
              onStart: () => onNotice(null),
              onSuccess: () => onNotice(null),
              onFailure: (gone) =>
                onNotice(gone ? { kind: 'gone' } : { kind: 'failed', title: todo.title }),
            }}
          />
        ))}
      </ul>
    </>
  )
}
