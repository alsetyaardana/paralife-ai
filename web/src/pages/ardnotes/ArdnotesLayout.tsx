import { NavLink, Outlet } from 'react-router-dom'
import { useShellTitle } from '../../shell/ShellTitleContext'
import { useEffect } from 'react'
import styles from './ardnotes.module.css'

export function ArdnotesLayout() {
  const { setShellTitle: setTitle } = useShellTitle()

  useEffect(() => {
    setTitle('Ardnotes')
    return () => setTitle('')
  }, [setTitle])

  return (
    <div className={styles.layout}>
      <nav className={styles.tabs}>
        <NavLink
          to="/app/ardnotes"
          end
          className={({ isActive }) => [styles.tab, isActive ? styles.active : ''].join(' ')}
        >
          Semua Catatan
        </NavLink>
        <NavLink
          to="/app/ardnotes/new"
          className={({ isActive }) => [styles.tab, isActive ? styles.active : ''].join(' ')}
        >
          Tulis Baru
        </NavLink>
      </nav>
      <Outlet />
    </div>
  )
}
