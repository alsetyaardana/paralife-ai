import { Outlet, useNavigate, useLocation } from 'react-router-dom'
import { PageTitle } from '../../shell/ShellTitleContext'
import styles from './AreasRoutines.module.css'

const TABS = [
  { key: '',          label: 'Ringkasan',  path: '/app/areas-routines' },
  { key: 'areas',     label: 'Areas',      path: '/app/areas-routines/areas' },
  { key: 'routines',  label: 'Rutinitas',  path: '/app/areas-routines/routines' },
  { key: 'playbooks', label: 'Playbook',   path: '/app/areas-routines/playbooks' },
]

function activeTab(pathname: string): string {
  const base = '/app/areas-routines'
  const rest = pathname.slice(base.length).replace(/^\//, '')
  if (!rest) return ''
  return rest.split('/')[0]
}

export function AreasRoutinesLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const current = activeTab(location.pathname)

  return (
    <>
      <PageTitle title="Areas & Routines" />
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
    </>
  )
}
