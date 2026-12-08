import { useLayoutEffect, useRef } from 'react'
import type { Todo } from '../../api/types'
import { useSetTodoDone } from './useTodos'
import { dueText } from './todoText'
import styles from './ContactTodosSection.module.css'

export function TodoItem({ todo, contactId }: { todo: Todo; contactId: string }) {
  const setDone = useSetTodoDone(contactId, todo.id)
  const checkbox = useRef<HTMLInputElement>(null)
  const wasPending = useRef(false)
  const isPending = setDone.isPending
  // Disabling the focused checkbox drops focus to body; once it is enabled again, take
  // focus back, but only if the user has not already moved it elsewhere.
  useLayoutEffect(() => {
    const settled = wasPending.current && !isPending
    wasPending.current = isPending
    const active = document.activeElement
    if (settled && (active === null || active === document.body)) checkbox.current?.focus()
  }, [isPending])
  const due = dueText(todo.dueDate)
  return (
    <li className={todo.isDone ? styles.done : undefined}>
      <label>
        <input
          ref={checkbox}
          type="checkbox"
          checked={todo.isDone}
          disabled={isPending}
          onChange={() => setDone.mutate(!todo.isDone)}
        />{' '}
        {todo.title}
      </label>
      {due !== null && <span className={styles.due}>{due}</span>}
    </li>
  )
}
