import type { ReactNode, Ref } from 'react'
import styles from './ErrorAlert.module.css'

type ErrorAlertProps = {
  children: ReactNode
  tabIndex?: number
  ref?: Ref<HTMLDivElement>
}

export function ErrorAlert({ children, tabIndex, ref }: ErrorAlertProps) {
  return (
    <div role="alert" className={styles.alert} tabIndex={tabIndex} ref={ref}>
      {children}
    </div>
  )
}
