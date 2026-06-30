import { useEffect, useState } from 'react'
import { Search, Plus, LogOut } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useSession } from '../session/SessionContext'
import { QuickCapture } from '../components/QuickCapture/QuickCapture'
import styles from './Header.module.css'

interface HeaderProps {
  title: string
  subtitle?: string
}

export function Header({ title, subtitle }: HeaderProps) {
  const { session } = useSession()
  const username = session.status === 'authenticated' ? session.user.username : ''
  const [captureOpen, setCaptureOpen] = useState(false)
  const navigate = useNavigate()

  function handleLogout() {
    const form = document.createElement('form')
    form.method = 'POST'
    form.action = '/logout'
    document.body.appendChild(form)
    form.submit()
  }

  function openSearch() {
    navigate('/app/search')
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        navigate('/app/search')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [navigate])

  return (
    <>
      <header className={styles.header}>
        {/* Page context */}
        <div className={styles.context}>
          <h1 className={styles.title}>{title}</h1>
          {subtitle && <span className={styles.subtitle}>{subtitle}</span>}
        </div>

        {/* Utilities */}
        <div className={styles.utils}>
          {/* Global search */}
          <button className={styles.searchBtn} aria-label="Cari" onClick={openSearch}>
            <Search size={16} />
            <span className={styles.searchPlaceholder}>Cari…</span>
            <kbd className={styles.kbd}>⌘K</kbd>
          </button>

          {/* Quick capture */}
          <button className={styles.iconBtn} aria-label="Quick Capture" onClick={() => setCaptureOpen(true)}>
            <Plus size={18} />
          </button>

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

      <QuickCapture open={captureOpen} onClose={() => setCaptureOpen(false)} />
    </>
  )
}
