import { Link, Outlet, useLocation } from 'react-router'
import { readNotice } from '../lib/notice'
import styles from './AppLayout.module.css'

export function AppLayout() {
  const location = useLocation()
  const notice = readNotice(location.state)

  return (
    <>
      <header className={styles.header}>
        <span className={styles.brand}>MicroCRM</span>
        <nav aria-label="Main">
          <Link to="/contacts">Contacts</Link>
        </nav>
      </header>
      <div role="status" aria-label="Notifications" className={styles.notifications}>
        {notice !== null && <p key={location.key}>{notice}</p>}
      </div>
      <main className={styles.main}>
        <Outlet />
      </main>
    </>
  )
}
