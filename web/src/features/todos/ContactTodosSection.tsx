import type { UseQueryResult } from '@tanstack/react-query'
import type { PagedResponse, Todo } from '../../api/types'
import { ErrorAlert } from '../../components/ErrorAlert'
import { AddTodoForm } from './AddTodoForm'
import { TodoItem } from './TodoItem'
import { todoCountText } from './todoText'
import styles from './ContactTodosSection.module.css'

type TodosBodyProps = { todos: UseQueryResult<PagedResponse<Todo>, Error> }
type ContactTodosSectionProps = TodosBodyProps & { contactId: string }

export function ContactTodosSection({ todos, contactId }: ContactTodosSectionProps) {
  return (
    <section>
      <h2>To-dos</h2>
      <AddTodoForm contactId={contactId} />
      <TodosBody todos={todos} contactId={contactId} />
    </section>
  )
}

function TodosBody({ todos, contactId }: ContactTodosSectionProps) {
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
          <TodoItem key={todo.id} todo={todo} contactId={contactId} />
        ))}
      </ul>
    </>
  )
}
