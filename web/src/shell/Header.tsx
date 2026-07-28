import { LogOut } from 'lucide-react'
import { useSession } from '../session/SessionContext'
import styles from './Header.module.css'

interface HeaderProps {
  title: string
  subtitle?: string
}

export function Header({ title, subtitle }: HeaderProps) {
  const { session } = useSession()
  const username = session.status === 'authenticated' ? session.user.username : ''

  function handleLogout() {
    const form = document.createElement('form')
    form.method = 'POST'
    form.action = '/logout'
    document.body.appendChild(form)
    form.submit()
  }

  return (
    <header className={styles.header}>
      {/* Page context */}
      <div className={styles.context}>
        <h1 className={styles.title}>{title}</h1>
        {subtitle && <span className={styles.subtitle}>{subtitle}</span>}
      </div>

      {/* Utilities */}
      <div className={styles.utils}>
        {/* Profile */}
        <div className={styles.profile}>
          <span className={styles.avatar}>{username.slice(0, 1).toUpperCase()}</span>
          <button
            className={styles.logoutBtn}
            onClick={handleLogout}
            title="Keluar"
            aria-label="Keluar"
          >
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </header>
  )
}
