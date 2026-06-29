import { BrowserRouter, Route, Routes, Navigate } from 'react-router-dom'
import { SessionProvider, useSession } from './session/SessionContext'
import { ToastProvider } from './components/Toast/Toast'
import { ShellTitleProvider } from './shell/ShellTitleContext'
import { AppShell } from './shell/AppShell'
import { Dashboard } from './pages/Dashboard'
import { FinanceTransactions } from './pages/finance/FinanceTransactions'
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
                  <Route path="finance"        element={<FinanceTransactions />} />
                  <Route path="finance/transactions" element={<FinanceTransactions />} />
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
