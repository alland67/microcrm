import type { ReactNode } from 'react'
import styles from './ErrorAlert.module.css'

export function ErrorAlert({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className={styles.alert}>
      {children}
    </div>
  )
}
