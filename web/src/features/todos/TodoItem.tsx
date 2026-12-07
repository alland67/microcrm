import type { Todo } from '../../api/types'
import { dueText } from './todoText'
import styles from './ContactTodosSection.module.css'

export function TodoItem({ todo }: { todo: Todo }) {
  const due = dueText(todo.dueDate)
  return (
    <li className={todo.isDone ? styles.done : undefined}>
      <label>
        <input type="checkbox" checked={todo.isDone} readOnly /> {todo.title}
      </label>
      {due !== null && <span className={styles.due}>{due}</span>}
    </li>
  )
}
