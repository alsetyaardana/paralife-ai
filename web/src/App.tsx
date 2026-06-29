import React from 'react'
import { BrowserRouter, Route, Routes, Navigate } from 'react-router-dom'
import { SessionProvider, useSession } from './session/SessionContext'
import { ToastProvider } from './components/Toast/Toast'
import { ShellTitleProvider } from './shell/ShellTitleContext'
import { AppShell } from './shell/AppShell'
import { Dashboard } from './pages/Dashboard'
import { FinanceLayout } from './pages/finance/FinanceLayout'
import { FinanceOverview } from './pages/finance/overview/FinanceOverview'
import { TransactionList } from './pages/finance/transactions/TransactionList'
import { TransactionDetail } from './pages/finance/transactions/TransactionDetail'
import { AccountList } from './pages/finance/accounts/AccountList'
import { AccountDetail } from './pages/finance/accounts/AccountDetail'
import { ReimbursementList } from './pages/finance/reimbursements/ReimbursementList'
import { CategoryList } from './pages/finance/categories/CategoryList'
import { ImportPage } from './pages/finance/import/ImportPage'
import { ImportHistoryList } from './pages/finance/import/ImportHistoryList'
import { ImportBatchDetail } from './pages/finance/import/ImportBatchDetail'
import { ReportsPlaceholder } from './pages/finance/reports/ReportsPlaceholder'
import { Placeholder } from './pages/Placeholder'
import styles from './App.module.css'

function AuthGate({ children }: { children: React.ReactNode }) {
  const { session, retry } = useSession()

  if (session.status === 'loading') {
    return (
      <div className={styles.gate}>
        <div className={styles.gateSpinner} />
        <p className={styles.gateText}>Memuat…</p>
      </div>
    )
  }

  if (session.status === 'unauthorized') {
    window.location.href = '/login'
    return null
  }

  if (session.status === 'error') {
    return (
      <div className={styles.gate}>
        <p className={styles.gateError}>{session.message}</p>
        <button className={styles.retryBtn} onClick={retry}>Coba lagi</button>
      </div>
    )
  }

  return <>{children}</>
}

export function App() {
  return (
    <BrowserRouter>
      <SessionProvider>
        <ShellTitleProvider>
          <ToastProvider>
            <AuthGate>
              <Routes>
                <Route path="/app" element={<AppShell />}>
                  <Route index element={<Dashboard />} />
                  <Route path="workspace"      element={<Placeholder title="Workspace" />} />
                  <Route path="ardspace"       element={<Placeholder title="Ardspace" />} />

                  {/* Finance — nested under FinanceLayout */}
                  <Route path="finance" element={<FinanceLayout />}>
                    <Route index element={<FinanceOverview />} />
                    <Route path="accounts" element={<AccountList />} />
                    <Route path="accounts/:id" element={<AccountDetail />} />
                    <Route path="transactions" element={<TransactionList />} />
                    <Route path="transactions/:id" element={<TransactionDetail />} />
                    <Route path="reimbursements" element={<ReimbursementList />} />
                    <Route path="categories" element={<CategoryList />} />
                    <Route path="import" element={<ImportPage />} />
                    <Route path="import/history" element={<ImportHistoryList />} />
                    <Route path="import/history/:id" element={<ImportBatchDetail />} />
                    <Route path="reports" element={<ReportsPlaceholder />} />
                  </Route>

                  <Route path="ardnotes"       element={<Placeholder title="Ardnotes" />} />
                  <Route path="areas-routines" element={<Placeholder title="Areas & Routines" />} />
                  <Route path="worknowledge"   element={<Placeholder title="Worknowledge" />} />
                  <Route path="tools"          element={<Placeholder title="Tools" />} />
                  <Route path="settings"       element={<Placeholder title="Settings" />} />
                </Route>
                <Route path="*" element={<Navigate to="/app" replace />} />
              </Routes>
            </AuthGate>
          </ToastProvider>
        </ShellTitleProvider>
      </SessionProvider>
    </BrowserRouter>
  )
}
