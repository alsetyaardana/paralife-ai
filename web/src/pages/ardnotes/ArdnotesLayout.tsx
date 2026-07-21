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
      <nav className={styles.tabs} aria-label="Ardnotes navigation">
        <NavLink
          to="/app/ardnotes/notes"
          className={({ isActive }) => [styles.tab, isActive ? styles.active : ''].join(' ')}
        >
          Notes
        </NavLink>
        <NavLink
          to="/app/ardnotes/blog"
          className={({ isActive }) => [styles.tab, isActive ? styles.active : ''].join(' ')}
        >
          Blog
        </NavLink>
      </nav>
      <Outlet />
    </div>
  )
}
