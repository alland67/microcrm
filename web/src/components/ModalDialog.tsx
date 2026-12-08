import { useEffect, useId, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import styles from './ModalDialog.module.css'

type ModalDialogProps = {
  title: string
  description: ReactNode
  dismissible: boolean
  onDismiss: () => void
  initialFocusRef: RefObject<HTMLElement | null>
  children: ReactNode
}

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'

function enabledFocusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => !el.matches(':disabled'),
  )
}

export function ModalDialog({
  title,
  description,
  dismissible,
  onDismiss,
  initialFocusRef,
  children,
}: ModalDialogProps) {
  const titleId = useId()
  const descriptionId = useId()
  const overlayRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)

  // Keep the latest props reachable from the document listener without re-subscribing.
  const latest = useRef({ dismissible, onDismiss })
  useEffect(() => {
    latest.current = { dismissible, onDismiss }
  })

  // Open: remember the opener, make the rest of the page inert, focus the initial element.
  // A layout effect, so on close `inert` is cleared before React commits the next page's content.
  useLayoutEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previous = Array.from(document.body.children)
      .filter((el) => el !== overlayRef.current)
      .map((el) => ({ el, inert: el.getAttribute('inert') }))
    for (const { el } of previous) el.setAttribute('inert', '')
    initialFocusRef.current?.focus()

    return () => {
      for (const { el, inert } of previous) {
        if (inert === null) el.removeAttribute('inert')
        else el.setAttribute('inert', inert)
      }
      opener?.focus()
    }
  }, [initialFocusRef])

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        if (latest.current.dismissible) latest.current.onDismiss()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const items = enabledFocusables(dialogRef.current)
      if (items.length === 0) {
        // Nothing to move to (e.g. every button is busy): keep focus on the dialog itself.
        event.preventDefault()
        dialogRef.current.focus()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      const outside = !dialogRef.current.contains(active)
      if (event.shiftKey && (active === first || outside)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || outside)) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  return createPortal(
    <div ref={overlayRef} className={styles.overlay}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
        className={styles.dialog}
      >
        <h2 id={titleId}>{title}</h2>
        <p id={descriptionId}>{description}</p>
        {children}
      </div>
    </div>,
    document.body,
  )
}
