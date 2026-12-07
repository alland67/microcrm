import type { UseQueryResult } from '@tanstack/react-query'
import type { PagedResponse, Todo } from '../../api/types'
import { TodoItem } from './TodoItem'
import { todoCountText } from './todoText'
import styles from './ContactTodosSection.module.css'

type ContactTodosSectionProps = { todos: UseQueryResult<PagedResponse<Todo>, Error> }

export function ContactTodosSection({ todos }: ContactTodosSectionProps) {
  const page = todos.data
  return (
    <section>
      <h2>To-dos</h2>
      {page && (
        <>
          <p className={styles.count}>{todoCountText(page.items.length, page.totalCount)}</p>
          <ul aria-label="To-dos" className={styles.list}>
            {page.items.map((todo) => (
              <TodoItem key={todo.id} todo={todo} />
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
