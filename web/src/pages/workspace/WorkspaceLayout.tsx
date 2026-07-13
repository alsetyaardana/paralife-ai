import { Outlet, useNavigate, useLocation } from 'react-router-dom'
import { PageTitle } from '../../shell/ShellTitleContext'
import { ModuleContext } from './ModuleContext'
import styles from './WorkspaceLayout.module.css'

const TABS = [
  { key: '',       label: 'Overview',        path: '/app/workspace' },
  { key: 'projects',  label: 'Proyek',       path: '/app/workspace/projects' },
  { key: 'items',  label: 'Task & Activity', path: '/app/workspace/items' },
  { key: 'matrix',   label: 'Matrix',        path: '/app/workspace/matrix' },
  { key: 'timebox',  label: 'Timebox',       path: '/app/workspace/timebox' },
  { key: 'report', label: 'Report',          path: '/app/workspace/report' },
]

function activeTab(pathname: string): string {
  const base = '/app/workspace'
  const rest = pathname.slice(base.length).replace(/^\//, '')
  if (!rest) return ''
  return rest.split('/')[0]
}

export function WorkspaceLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const current = activeTab(location.pathname)

  return (
    <ModuleContext.Provider value="workspace">
      <PageTitle title="Workspace" />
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
