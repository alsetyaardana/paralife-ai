import React from 'react'
import { BrowserRouter, Route, Routes, Navigate, useLocation } from 'react-router-dom'
import { SessionProvider, useSession } from './session/SessionContext'
import { ToastProvider } from './components/Toast/Toast'
import { ShellTitleProvider } from './shell/ShellTitleContext'
import { AppShell } from './shell/AppShell'
import { Dashboard } from './pages/Dashboard'
import { LoginPage } from './pages/auth/LoginPage'
import { FinanceLayout } from './pages/finance/FinanceLayout'
import { FinanceOverview } from './pages/finance/overview/FinanceOverview'
import { TransactionList } from './pages/finance/transactions/TransactionList'
import { TransactionDetail } from './pages/finance/transactions/TransactionDetail'
import { AccountList } from './pages/finance/accounts/AccountList'
import { AccountDetail } from './pages/finance/accounts/AccountDetail'
import { ReimbursementList } from './pages/finance/reimbursements/ReimbursementList'
import { CategoryList } from './pages/finance/categories/CategoryList'
import { BudgetList } from './pages/finance/budgets/BudgetList'
import { ImportPage } from './pages/finance/import/ImportPage'
import { ImportHistoryList } from './pages/finance/import/ImportHistoryList'
import { ImportBatchDetail } from './pages/finance/import/ImportBatchDetail'
import { ReportsPage } from './pages/finance/reports/ReportsPage'
import { WorkspaceLayout } from './pages/workspace/WorkspaceLayout'
import { ArdspaceLayout } from './pages/workspace/ArdspaceLayout'
import { WorkspaceOverview } from './pages/workspace/WorkspaceOverview'
import { ProjectList } from './pages/workspace/projects/ProjectList'
import { ProjectDetail } from './pages/workspace/projects/ProjectDetail'
import { TaskDetail } from './pages/workspace/tasks/TaskDetail'
import { ActivityDetail } from './pages/workspace/activities/ActivityDetail'
import { WorkspaceItemsPage } from './pages/workspace/items/WorkspaceItemsPage'
import { ReportPage } from './pages/workspace/report/ReportPage'
import { MatrixPage } from './pages/workspace/matrix/MatrixPage'
import { TimeboxPage } from './pages/workspace/timebox/TimeboxPage'
import { AreasRoutinesLayout } from './pages/areas-routines/AreasRoutinesLayout'
import { AreasRoutinesOverview } from './pages/areas-routines/AreasRoutinesOverview'
import { AreaList } from './pages/areas-routines/areas/AreaList'
import { AreaDetail } from './pages/areas-routines/areas/AreaDetail'
import { RoutineList } from './pages/areas-routines/routines/RoutineList'
import { RoutineDetail } from './pages/areas-routines/routines/RoutineDetail'
import { PlaybookList } from './pages/areas-routines/playbooks/PlaybookList'
import { PlaybookDetail } from './pages/areas-routines/playbooks/PlaybookDetail'
import { SearchPage } from './pages/search/SearchPage'
import { ArdnotesLayout } from './pages/ardnotes/ArdnotesLayout'
import { NoteList } from './pages/ardnotes/NoteList'
import { NoteDetail } from './pages/ardnotes/NoteDetail'
import { NoteNew } from './pages/ardnotes/NoteNew'
import { LegacyNoteRedirect } from './pages/ardnotes/LegacyNoteRedirect'
import { WorkknowledgePage } from './pages/worknowledge/WorkknowledgePage'
import { WorkAssetDetail } from './pages/worknowledge/WorkAssetDetail'
import { ToolsPage } from './pages/tools/ToolsPage'
import { SettingsPage } from './pages/settings/SettingsPage'
import { BackupPage } from './pages/backup/BackupPage'
import styles from './App.module.css'

function AuthGate({ children }: { children: React.ReactNode }) {
  const { session, retry } = useSession()
  const location = useLocation()

  if (session.status === 'loading') {
    return (
      <div className={styles.gate}>
        <div className={styles.gateSpinner} />
        <p className={styles.gateText}>Memuat…</p>
      </div>
    )
  }

  if (session.status === 'unauthorized') {
    const next = `${location.pathname}${location.search}`
    window.location.href = `/login?next=${encodeURIComponent(next)}`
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
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="/*"
                element={
                  <AuthGate>
                    <Routes>
                      <Route path="/app" element={<AppShell />}>
                  <Route index element={<Dashboard />} />
                  {/* Workspace — nested under WorkspaceLayout */}
                  <Route path="workspace" element={<WorkspaceLayout />}>
                    <Route index element={<WorkspaceOverview />} />
                    <Route path="projects" element={<ProjectList />} />
                    <Route path="projects/:projectId" element={<ProjectDetail />} />
                    <Route path="items" element={<WorkspaceItemsPage />} />
                    {/* Legacy list routes — kept for old bookmarks/deep links, redirect to the unified page */}
                    <Route path="tasks" element={<Navigate to="/app/workspace/items?item_type=task" replace />} />
                    <Route path="tasks/:taskId" element={<TaskDetail />} />
                    <Route path="activities" element={<Navigate to="/app/workspace/items?item_type=activity" replace />} />
                    <Route path="activities/:activityId" element={<ActivityDetail />} />
                    <Route path="matrix" element={<MatrixPage />} />
                    <Route path="timebox" element={<TimeboxPage />} />
                    <Route path="report" element={<ReportPage />} />
                  </Route>
                  {/* Ardspace — same pages as Workspace, module=ardspace */}
                  <Route path="ardspace" element={<ArdspaceLayout />}>
                    <Route index element={<WorkspaceOverview />} />
                    <Route path="projects" element={<ProjectList />} />
                    <Route path="projects/:projectId" element={<ProjectDetail />} />
                    <Route path="items" element={<WorkspaceItemsPage />} />
                    <Route path="tasks" element={<Navigate to="/app/ardspace/items?item_type=task" replace />} />
                    <Route path="tasks/:taskId" element={<TaskDetail />} />
                    <Route path="activities" element={<Navigate to="/app/ardspace/items?item_type=activity" replace />} />
                    <Route path="activities/:activityId" element={<ActivityDetail />} />
                    <Route path="matrix" element={<MatrixPage />} />
                    <Route path="timebox" element={<TimeboxPage />} />
                    <Route path="report" element={<ReportPage />} />
                  </Route>

                  {/* Finance — nested under FinanceLayout */}
                  <Route path="finance" element={<FinanceLayout />}>
                    <Route index element={<FinanceOverview />} />
                    <Route path="accounts" element={<AccountList />} />
                    <Route path="accounts/:id" element={<AccountDetail />} />
                    <Route path="transactions" element={<TransactionList />} />
                    <Route path="transactions/:id" element={<TransactionDetail />} />
                    <Route path="reimbursements" element={<ReimbursementList />} />
                    <Route path="categories" element={<CategoryList />} />
                    <Route path="budgets" element={<BudgetList />} />
                    <Route path="import" element={<ImportPage />} />
                    <Route path="import/history" element={<ImportHistoryList />} />
                    <Route path="import/history/:id" element={<ImportBatchDetail />} />
                    <Route path="reports" element={<ReportsPage />} />
                  </Route>

                  {/* Ardnotes — one Note entity, two workflows split by
                      entry_type: Notes (internal) and Blog (publication). */}
                  <Route path="ardnotes" element={<ArdnotesLayout />}>
                    <Route index element={<Navigate to="notes" replace />} />
                    <Route path="notes" element={<NoteList mode="notes" />} />
                    <Route path="notes/new" element={<NoteNew mode="notes" />} />
                    <Route path="notes/:noteId" element={<NoteDetail mode="notes" />} />
                    <Route path="blog" element={<NoteList mode="blog" />} />
                    <Route path="blog/new" element={<NoteNew mode="blog" />} />
                    <Route path="blog/:noteId" element={<NoteDetail mode="blog" />} />
                    {/* Legacy deep links (pre-split). Static segments above
                        outrank :noteId, so /notes, /blog, /new never land here. */}
                    <Route path="new" element={<Navigate to="../notes/new" replace />} />
                    <Route path=":noteId" element={<LegacyNoteRedirect />} />
                  </Route>

                  {/* Areas & Routines — nested under AreasRoutinesLayout */}
                  <Route path="areas-routines" element={<AreasRoutinesLayout />}>
                    <Route index element={<AreasRoutinesOverview />} />
                    <Route path="areas" element={<AreaList />} />
                    <Route path="areas/:id" element={<AreaDetail />} />
                    <Route path="routines" element={<RoutineList />} />
                    <Route path="routines/:id" element={<RoutineDetail />} />
                    <Route path="playbooks" element={<PlaybookList />} />
                    <Route path="playbooks/:id" element={<PlaybookDetail />} />
                  </Route>
                  <Route path="search"          element={<SearchPage />} />
                  {/* Worknowledge */}
                  <Route path="worknowledge" element={<WorkknowledgePage />} />
                  <Route path="worknowledge/:assetId" element={<WorkAssetDetail />} />

                  <Route path="tools"    element={<ToolsPage />} />
                  <Route path="settings" element={<SettingsPage />} />
                  <Route path="backup"   element={<BackupPage />} />
                      </Route>
                      <Route path="*" element={<Navigate to="/app" replace />} />
                    </Routes>
                  </AuthGate>
                }
              />
            </Routes>
          </ToastProvider>
        </ShellTitleProvider>
      </SessionProvider>
    </BrowserRouter>
  )
}
