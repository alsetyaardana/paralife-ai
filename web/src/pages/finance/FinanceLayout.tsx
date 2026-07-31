import { Outlet, useNavigate, useLocation } from 'react-router-dom'
import { PageTitle } from '../../shell/ShellTitleContext'
import styles from './FinanceLayout.module.css'

const TABS = [
  { key: '',             label: 'Overview',        path: '/app/finance' },
  { key: 'accounts',    label: 'Accounts',         path: '/app/finance/accounts' },
  { key: 'transactions',label: 'Transactions',     path: '/app/finance/transactions' },
  { key: 'reimbursements',label:'Reimbursements',  path: '/app/finance/reimbursements' },
  { key: 'categories',  label: 'Categories',       path: '/app/finance/categories' },
  { key: 'budgets',     label: 'Budgets',          path: '/app/finance/budgets' },
  { key: 'import',      label: 'Import',           path: '/app/finance/import' },
  { key: 'import/history',label:'Import History',  path: '/app/finance/import/history' },
  { key: 'reports',     label: 'Reports',          path: '/app/finance/reports' },
]

function activeTab(pathname: string): string {
  const base = '/app/finance'
  const rest = pathname.slice(base.length).replace(/^\//, '')
  if (!rest) return ''
  const seg = rest.split('/')[0]
  if (seg === 'import') {
    const sub = rest.split('/')[1]
    if (sub === 'history') return 'import/history'
  }
  return seg
}

export function FinanceLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const current = activeTab(location.pathname)

  return (
    <>
      <PageTitle title="Ardfinance" />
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
