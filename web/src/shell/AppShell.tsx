import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Header } from './Header'
import styles from './AppShell.module.css'
import { useShellTitle } from './ShellTitleContext'

export function AppShell() {
  const [collapsed, setCollapsed] = useState(false)
  const { title, subtitle } = useShellTitle()

  return (
    <div className={styles.layout}>
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
      <div className={styles.main}>
        <Header title={title} subtitle={subtitle} />
        <main className={styles.content}>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
