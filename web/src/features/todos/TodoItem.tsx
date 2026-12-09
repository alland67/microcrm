import { useLayoutEffect, useRef } from 'react'
import type { Todo } from '../../api/types'
import { isNotFound } from '../../api/client'
import { useSetTodoDone, type SetTodoDoneOutcome } from './useTodos'
import { dueText } from './todoText'
import styles from './ContactTodosSection.module.css'

type TodoItemProps = { todo: Todo; contactId: string; outcome: SetTodoDoneOutcome }

export function TodoItem({ todo, contactId, outcome }: TodoItemProps) {
  const setDone = useSetTodoDone(contactId, todo.id, outcome)
  const checkbox = useRef<HTMLInputElement>(null)
  const wasPending = useRef(false)
  const isPending = setDone.isPending
  // On a 404 the section's alert takes focus instead (the item is about to disappear).
  const isGone = isNotFound(setDone.error)
  // Disabling the focused checkbox drops focus to body; once it is enabled again, take
  // focus back, but only if the user has not already moved it elsewhere.
  useLayoutEffect(() => {
    const settled = wasPending.current && !isPending
    wasPending.current = isPending
    const active = document.activeElement
    if (settled && !isGone && (active === null || active === document.body))
      checkbox.current?.focus()
  }, [isPending, isGone])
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
