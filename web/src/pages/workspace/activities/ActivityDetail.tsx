import { useRef, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, Edit2, Trash2 } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { useGoBack } from '../../../hooks/useGoBack'
import { activitiesApi } from '../../../api/workspace'
import { Button } from '../../../components/Button/Button'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { SkeletonRow } from '../../../components/Skeleton/Skeleton'
import { EditModal, type EditModalHandle } from '../../../components/EditModal/EditModal'
import { Modal } from '../../../components/Modal/Modal'
import { useToast } from '../../../components/Toast/Toast'
import { AttachmentPanel } from '../../../components/AttachmentPanel/AttachmentPanel'
import {
  TaskStatusBadge, QuadrantBadge, fmtDate, fmtMinutes, ACTIVITY_TYPE_LABELS, DeferredInfo,
} from '../../domainUtils'
import { ActivityForm } from './ActivityForm'
import { useModule, moduleBasePath } from '../ModuleContext'
import styles from '../workspace.module.css'

export function ActivityDetail() {
  const { activityId } = useParams<{ activityId: string }>()
  const navigate = useNavigate()
  const module = useModule()
  const base = moduleBasePath(module)
  const goBack = useGoBack(`${base}/activities`)
  const { showToast } = useToast()
  const [rev, setRev] = useState(0)
  const [editOpen, setEditOpen] = useState(false)
  const [editDirty, setEditDirty] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const editModalRef = useRef<EditModalHandle>(null)

  const [activityState, reload] = useApiData(
    (sig) => activitiesApi.get(Number(activityId), sig),
    [activityId, rev],
  )

  const activity = activityState.status === 'ok' ? activityState.data : null

  // Notes/Outcome are authored as Markdown (same toolbar as Ardnotes) — fetch
  // the server-rendered HTML alongside the activity so headings/lists/bold/
  // images display correctly instead of as raw markdown syntax.
  const [previewState] = useApiData(
    () => (activity ? activitiesApi.preview(activity.id) : Promise.resolve(null)),
    [activity?.id, rev],
  )
  const preview = previewState.status === 'ok' ? previewState.data : null

  async function handleDelete() {
    setDeleting(true)
    try {
      await activitiesApi.delete(Number(activityId))
      showToast('Aktivitas berhasil dihapus', 'success')
      navigate(`${base}/activities`)
    } catch {
      showToast('Gagal menghapus aktivitas', 'error')
      setDeleting(false)
    }
  }

  function onMutate(msg: string) {
    setRev(r => r + 1)
    showToast(msg, 'success')
  }

  return (
    <div>
      <div className={styles.topBar}>
        <div className={styles.topBarLeft}>
          <Button variant="ghost" size="sm" onClick={goBack}>
            <ArrowLeft size={14} /> Aktivitas
          </Button>
          {activity && (
            <div className={styles.breadcrumb}>
              <span className={styles.breadcrumbSep}>/</span>
              <span>{activity.title}</span>
            </div>
          )}
        </div>
        {activity && (
          <div className={styles.actionRow}>
            <Button variant="secondary" size="sm" onClick={() => setEditOpen(true)}>
              <Edit2 size={13} /> Edit
            </Button>
            <Button variant="danger" size="sm" onClick={() => setDeleteOpen(true)}>
              <Trash2 size={13} /> Hapus
            </Button>
          </div>
        )}
      </div>

      {activityState.status === 'loading' && (
        <div>{Array.from({ length: 4 }).map((_, i) => <SkeletonRow key={i} cols={3} />)}</div>
      )}

      {activityState.status === 'error' && (
        <ErrorState message={activityState.message} onRetry={reload} />
      )}

      {activity && (
        <div className={styles.detailCard}>
          <h2 className={styles.detailTitle}>{activity.title}</h2>

          <div className={styles.detailMeta}>
            <div className={styles.detailMetaItem}>
              <span className={styles.detailMetaLabel}>Tipe</span>
              <span className={styles.detailMetaValue}>
                {ACTIVITY_TYPE_LABELS[activity.activity_type] ?? activity.activity_type}
              </span>
            </div>

            <div className={styles.detailMetaItem}>
              <span className={styles.detailMetaLabel}>Status</span>
              <TaskStatusBadge status={activity.status} />
            </div>

            {activity.status === 'deferred' && (
              <div className={styles.detailMetaItem}>
                <span className={styles.detailMetaLabel}>Info Tertunda</span>
                <span className={styles.detailMetaValue}>
                  <DeferredInfo originalScheduledDate={activity.original_scheduled_date} rescheduledDate={activity.rescheduled_date} />
                </span>
              </div>
            )}

            {activity.quadrant && (
              <div className={styles.detailMetaItem}>
                <span className={styles.detailMetaLabel}>Kuadran</span>
                <QuadrantBadge quadrant={activity.quadrant} />
              </div>
            )}

            <div className={styles.detailMetaItem}>
              <span className={styles.detailMetaLabel}>End Date</span>
              <span className={styles.detailMetaValue}>{fmtDate(activity.deadline)}</span>
            </div>

            {activity.timebox_date && (
              <div className={styles.detailMetaItem}>
                <span className={styles.detailMetaLabel}>Start Date</span>
                <span className={styles.detailMetaValue}>
                  {activity.timebox_date}
                  {activity.timebox_start && ` ${activity.timebox_start}`}
                  {activity.timebox_end && `–${activity.timebox_end}`}
                </span>
              </div>
            )}

            <div className={styles.detailMetaItem}>
              <span className={styles.detailMetaLabel}>Estimasi</span>
              <span className={styles.detailMetaValue}>{fmtMinutes(activity.estimate_minutes)}</span>
            </div>

            <div className={styles.detailMetaItem}>
              <span className={styles.detailMetaLabel}>Aktual</span>
              <span className={styles.detailMetaValue}>{fmtMinutes(activity.actual_minutes)}</span>
            </div>
          </div>

          {activity.notes && (
            <div style={{ marginTop: 16 }}>
              <p style={{ margin: '0 0 6px', fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)', textTransform: 'uppercase' }}>
                Goals
              </p>
              {preview ? (
                <div className={styles.markdownBody} dangerouslySetInnerHTML={{ __html: preview.notes_html }} />
              ) : (
                <p className={styles.detailDescription}>{activity.notes}</p>
              )}
            </div>
          )}

          {activity.outcome && (
            <div style={{ marginTop: 16 }}>
              <p style={{ margin: '0 0 6px', fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)', textTransform: 'uppercase' }}>
                Hasil / Outcome
              </p>
              {preview ? (
                <div className={styles.markdownBody} dangerouslySetInnerHTML={{ __html: preview.outcome_html }} />
              ) : (
                <p className={styles.detailDescription}>{activity.outcome}</p>
              )}
            </div>
          )}

          <AttachmentPanel entityType="activity" entityId={activity.id} />
        </div>
      )}

      <EditModal ref={editModalRef} open={editOpen} title="Edit Aktivitas" isDirty={editDirty} onClose={() => setEditOpen(false)}>
        {activity && (
          <ActivityForm
            key={activity.id}
            initial={activity}
            twoColumn
            saveAndClose
            onDirtyChange={setEditDirty}
            onSavedStayOpen={() => onMutate('Aktivitas berhasil disimpan')}
            onSuccess={() => { setEditOpen(false); onMutate('Aktivitas berhasil disimpan') }}
            onCancel={() => editModalRef.current?.requestClose()}
          />
        )}
      </EditModal>

      <Modal open={deleteOpen} title="Hapus Aktivitas" onClose={() => setDeleteOpen(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <p style={{ margin: 0, fontSize: 'var(--font-size-sm)' }}>
            Hapus aktivitas <strong>{activity?.title}</strong>? Tindakan ini tidak dapat dibatalkan.
          </p>
          <div className={styles.formActions}>
            <Button variant="secondary" onClick={() => setDeleteOpen(false)} disabled={deleting}>Batal</Button>
            <Button variant="danger" onClick={handleDelete} disabled={deleting}>
              {deleting ? 'Menghapus…' : 'Hapus Aktivitas'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
