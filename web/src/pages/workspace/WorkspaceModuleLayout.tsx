import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { PageTitle } from '../../shell/ShellTitleContext'
import {
  ModuleContext,
  moduleBasePath,
  moduleLabel,
  type WorkspaceModule,
} from './ModuleContext'
import styles from './WorkspaceLayout.module.css'

const TABS = [
  { key: '', label: 'Overview', suffix: '' },
  { key: 'projects', label: 'Proyek', suffix: '/projects' },
  { key: 'items', label: 'Task & Activity', suffix: '/items' },
  { key: 'matrix', label: 'Matrix', suffix: '/matrix' },
  { key: 'timebox', label: 'Timebox', suffix: '/timebox' },
  { key: 'report', label: 'Report', suffix: '/report' },
]

function activeTab(pathname: string, base: string): string {
  const rest = pathname.slice(base.length).replace(/^\//, '')
  if (!rest) return ''
  return rest.split('/')[0]
}

export function WorkspaceModuleLayout({ module }: { module: WorkspaceModule }) {
  const location = useLocation()
  const base = moduleBasePath(module)
  const label = moduleLabel(module)
  const current = activeTab(location.pathname, base)

  return (
    <ModuleContext.Provider value={module}>
      <PageTitle title={label} />
      <div className={styles.root}>
        <nav className={styles.tabs} role="tablist" aria-label={`${label} navigation`}>
          {TABS.map((tab) => (
            <NavLink
              key={tab.key}
              to={`${base}${tab.suffix}`}
              role="tab"
              aria-selected={current === tab.key}
              className={[styles.tab, current === tab.key ? styles.tabActive : ''].join(' ')}
              end={tab.key === ''}
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>
        <div className={styles.content}>
          <Outlet />
        </div>
      </div>
    </ModuleContext.Provider>
  )
}
