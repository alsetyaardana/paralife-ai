import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle, Circle } from 'lucide-react'
import { useApiData } from '../../hooks/useApiData'
import { areasApi, routinesApi, playbooksApi } from '../../api/ardspace'
import type { Routine } from '../../api/ardspace'
import { Button } from '../../components/Button/Button'
import { ErrorState } from '../../components/ErrorState/ErrorState'
import { EmptyState } from '../../components/EmptyState/EmptyState'
import { useToast } from '../../components/Toast/Toast'
import { CADENCE_LABELS } from '../domainUtils'
import styles from './AreasRoutines.module.css'

const todayStr = new Date().toISOString().slice(0, 10)

export function AreasRoutinesOverview() {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [rev, setRev] = useState(0)
  const [checkingIn, setCheckingIn] = useState<Set<number>>(new Set())

  const [areasState] = useApiData((sig) => areasApi.list({}, sig), [rev])
  const [routinesState] = useApiData((sig) => routinesApi.list({}, sig), [rev])
  const [playbooksState] = useApiData((sig) => playbooksApi.list({}, sig), [rev])

  const areas = areasState.status === 'ok' ? areasState.data.areas : []
  const routines = routinesState.status === 'ok' ? routinesState.data.routines : []
  const playbooks = playbooksState.status === 'ok' ? playbooksState.data.playbooks : []

  const activeRoutines = routines.filter((r) => r.status === 'active')
  const doneToday = activeRoutines.filter((r) => r.last_done_date === todayStr)

  async function handleCheckIn(routine: Routine) {
    setCheckingIn((s) => new Set(s).add(routine.id))
    try {
      await routinesApi.complete(routine.id, todayStr, '')
      setRev((r) => r + 1)
      showToast(`"${routine.title}" selesai hari ini`, 'success')
    } catch {
      showToast('Gagal check-in rutinitas', 'error')
    } finally {
      setCheckingIn((s) => { const n = new Set(s); n.delete(routine.id); return n })
    }
  }

  const isLoading =
    areasState.status === 'loading' ||
    routinesState.status === 'loading' ||
    playbooksState.status === 'loading'

  const hasError =
    areasState.status === 'error' ||
    routinesState.status === 'error' ||
    playbooksState.status === 'error'

  return (
    <div>
      <div className={styles.pageHeader}>
        <div>
          <h2 className={styles.pageTitle}>Ringkasan</h2>
          <p className={styles.pageSubtitle}>Gambaran umum areas, rutinitas, dan playbook Anda</p>
        </div>
      </div>

      {isLoading && <p className={styles.loading}>Memuat…</p>}
      {hasError && !isLoading && (
        <ErrorState
          message="Gagal memuat data"
          onRetry={() => setRev((r) => r + 1)}
        />
      )}

      {!isLoading && !hasError && (
        <>
          {/* Count cards */}
          <div className={styles.countCards}>
            <div className={styles.countCard} onClick={() => navigate('/app/areas-routines/areas')} role="button" tabIndex={0}>
              <div className={styles.countCardValue}>{areas.length}</div>
              <div className={styles.countCardLabel}>Total Areas</div>
            </div>
            <div className={styles.countCard} onClick={() => navigate('/app/areas-routines/routines')} role="button" tabIndex={0}>
              <div className={styles.countCardValue}>{activeRoutines.length}</div>
              <div className={styles.countCardLabel}>Rutinitas Aktif</div>
            </div>
            <div className={styles.countCard}>
              <div className={styles.countCardValue}>{doneToday.length} / {activeRoutines.length}</div>
              <div className={styles.countCardLabel}>Selesai Hari Ini</div>
            </div>
            <div className={styles.countCard} onClick={() => navigate('/app/areas-routines/playbooks')} role="button" tabIndex={0}>
              <div className={styles.countCardValue}>{playbooks.length}</div>
              <div className={styles.countCardLabel}>Playbook</div>
            </div>
          </div>

          {/* Active routines check-in */}
          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>Rutinitas Aktif — Hari Ini</h3>
            {activeRoutines.length === 0 ? (
              <EmptyState
                title="Belum ada rutinitas aktif"
                description="Tambahkan rutinitas di tab Rutinitas."
                action={
                  <Button variant="primary" size="sm" onClick={() => navigate('/app/areas-routines/routines')}>
                    Ke Rutinitas
                  </Button>
                }
              />
            ) : (
              activeRoutines.map((routine) => {
                const isDone = routine.last_done_date === todayStr
                return (
                  <div
                    key={routine.id}
                    className={[styles.routineRow, isDone ? styles.routineRowDone : ''].join(' ')}
                  >
                    {isDone
                      ? <CheckCircle size={18} color="var(--color-success, #22c55e)" />
                      : <Circle size={18} color="var(--color-text-secondary)" />
                    }
                    <span
                      className={styles.routineRowName}
                      style={{ cursor: 'pointer' }}
                      onClick={() => navigate(`/app/areas-routines/routines/${routine.id}`)}
                    >
                      {routine.title}
                    </span>
                    <span className={styles.routineRowMeta}>
                      {CADENCE_LABELS[routine.cadence] ?? routine.cadence}
                      {routine.time_window ? ` · ${routine.time_window}` : ''}
                    </span>
                    {!isDone && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleCheckIn(routine)}
                        disabled={checkingIn.has(routine.id)}
                      >
                        {checkingIn.has(routine.id) ? 'Menyimpan…' : 'Selesai'}
                      </Button>
                    )}
                  </div>
                )
              })
            )}
          </div>

          {/* Quick links */}
          <div className={styles.section}>
            <h3 className={styles.sectionTitle}>Tautan Cepat</h3>
            <div className={styles.quickLinks}>
              <Button variant="secondary" size="sm" onClick={() => navigate('/app/areas-routines/areas')}>
                Kelola Areas
              </Button>
              <Button variant="secondary" size="sm" onClick={() => navigate('/app/areas-routines/routines')}>
                Kelola Rutinitas
              </Button>
              <Button variant="secondary" size="sm" onClick={() => navigate('/app/areas-routines/playbooks')}>
                Kelola Playbook
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
