import { Outlet, useNavigate, useLocation } from 'react-router-dom'
import { PageTitle } from '../../shell/ShellTitleContext'
import { ModuleContext } from './ModuleContext'
import styles from './WorkspaceLayout.module.css'

const TABS = [
  { key: '',           label: 'Overview',  path: '/app/ardspace' },
  { key: 'projects',  label: 'Proyek',     path: '/app/ardspace/projects' },
  { key: 'tasks',     label: 'Task',       path: '/app/ardspace/tasks' },
  { key: 'activities',label: 'Aktivitas',  path: '/app/ardspace/activities' },
  { key: 'matrix',   label: 'Matrix',      path: '/app/ardspace/matrix' },
  { key: 'timebox',  label: 'Timebox',     path: '/app/ardspace/timebox' },
]

function activeTab(pathname: string): string {
  const base = '/app/ardspace'
  const rest = pathname.slice(base.length).replace(/^\//, '')
  if (!rest) return ''
  return rest.split('/')[0]
}

export function ArdspaceLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const current = activeTab(location.pathname)

  return (
    <ModuleContext.Provider value="ardspace">
      <PageTitle title="Ardspace" />
      <div className={styles.root}>
        <nav className={styles.tabs} role="tablist">
          {TABS.map((t) => (
            <button
              key={t.key}
              role="tab"
              aria-selected={current === t.key}
              className={[styles.tab, current === t.key ? styles.tabActive : ''].join(' ')}
              onClick={() => navigate(t.path)}
            >
              {t.label}
            </button>
          ))}
        </nav>
        <div className={styles.content}>
          <Outlet />
        </div>
      </div>
    </ModuleContext.Provider>
  )
}
