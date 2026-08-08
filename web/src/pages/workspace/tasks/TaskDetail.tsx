import { useRef, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, Edit2, Trash2 } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { useGoBack } from '../../../hooks/useGoBack'
import { tasksApi, projectsApi } from '../../../api/workspace'
import { Button } from '../../../components/Button/Button'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { SkeletonRow } from '../../../components/Skeleton/Skeleton'
import { EditModal, type EditModalHandle } from '../../../components/EditModal/EditModal'
import { Modal } from '../../../components/Modal/Modal'
import { useToast } from '../../../components/Toast/Toast'
import { AttachmentPanel } from '../../../components/AttachmentPanel/AttachmentPanel'
import {
  TaskStatusBadge, QuadrantBadge, ProgressBar, fmtDate, fmtMinutes, DeferredInfo,
} from '../../domainUtils'
import { TaskForm } from './TaskForm'
import { useModule, moduleBasePath } from '../ModuleContext'
import styles from '../workspace.module.css'

export function TaskDetail() {
  const { taskId } = useParams<{ taskId: string }>()
  const navigate = useNavigate()
  const module = useModule()
  const base = moduleBasePath(module)
  const goBack = useGoBack(`${base}/tasks`)
  const { showToast } = useToast()
  const [rev, setRev] = useState(0)
  const [editOpen, setEditOpen] = useState(false)
  const [editDirty, setEditDirty] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const editModalRef = useRef<EditModalHandle>(null)

  const [taskState, reload] = useApiData(
    (sig) => tasksApi.get(Number(taskId), sig),
    [taskId, rev],
  )
  const [projectsState] = useApiData(
    (sig) => projectsApi.list({ module, status: 'active' }, sig),
    [],
  )

  const task = taskState.status === 'ok' ? taskState.data : null

  // Notes/Outcome are authored as Markdown (same toolbar as Ardnotes) — fetch
  // the server-rendered HTML alongside the task so headings/lists/bold/images
  // display correctly instead of as raw markdown syntax.
  const [previewState] = useApiData(
    () => (task ? tasksApi.preview(task.id) : Promise.resolve(null)),
    [task?.id, rev],
  )
  const preview = previewState.status === 'ok' ? previewState.data : null

  const projects = projectsState.status === 'ok' ? projectsState.data.projects : []

  async function handleDelete() {
    setDeleting(true)
    try {
      await tasksApi.delete(Number(taskId))
      showToast('Task berhasil dihapus', 'success')
      navigate(`${base}/tasks`)
    } catch {
      showToast('Gagal menghapus task', 'error')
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
            <ArrowLeft size={14} /> Task
          </Button>
          {task && (
            <div className={styles.breadcrumb}>
              <span className={styles.breadcrumbSep}>/</span>
              <span>{task.title}</span>
            </div>
          )}
        </div>
        {task && (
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

      {taskState.status === 'loading' && (
        <div>{Array.from({ length: 4 }).map((_, i) => <SkeletonRow key={i} cols={3} />)}</div>
      )}

      {taskState.status === 'error' && (
        <ErrorState message={taskState.message} onRetry={reload} />
      )}

      {task && (
        <div className={styles.detailCard}>
          <h2 className={styles.detailTitle}>{task.title}</h2>

          <div className={styles.detailMeta}>
            <div className={styles.detailMetaItem}>
              <span className={styles.detailMetaLabel}>Proyek</span>
              {task.project_id ? (
                <button
                  className={styles.breadcrumbLink}
                  onClick={() => navigate(`${base}/projects/${task.project_id}`)}
                >
                  {task.project_name ?? `#${task.project_id}`}
                </button>
              ) : (
                <span className={styles.detailMetaValue}>—</span>
              )}
            </div>

            <div className={styles.detailMetaItem}>
              <span className={styles.detailMetaLabel}>Status</span>
              <TaskStatusBadge status={task.status} />
            </div>

            {task.status === 'deferred' && (
              <div className={styles.detailMetaItem}>
                <span className={styles.detailMetaLabel}>Info Tertunda</span>
                <span className={styles.detailMetaValue}>
                  <DeferredInfo originalScheduledDate={task.original_scheduled_date} rescheduledDate={task.rescheduled_date} />
                </span>
              </div>
            )}

            {task.quadrant && (
              <div className={styles.detailMetaItem}>
                <span className={styles.detailMetaLabel}>Kuadran</span>
                <QuadrantBadge quadrant={task.quadrant} />
              </div>
            )}

            <div className={styles.detailMetaItem}>
              <span className={styles.detailMetaLabel}>End Date</span>
              <span className={styles.detailMetaValue}>{fmtDate(task.deadline)}</span>
            </div>

            {task.timebox_date && (
              <div className={styles.detailMetaItem}>
                <span className={styles.detailMetaLabel}>Start Date</span>
                <span className={styles.detailMetaValue}>
                  {task.timebox_date}
                  {task.timebox_start && ` ${task.timebox_start}`}
                  {task.timebox_end && `–${task.timebox_end}`}
                </span>
              </div>
            )}

            <div className={styles.detailMetaItem}>
              <span className={styles.detailMetaLabel}>Estimasi</span>
              <span className={styles.detailMetaValue}>{fmtMinutes(task.estimate_minutes)}</span>
            </div>

            <div className={styles.detailMetaItem}>
              <span className={styles.detailMetaLabel}>Aktual</span>
              <span className={styles.detailMetaValue}>{fmtMinutes(task.actual_minutes)}</span>
            </div>
          </div>

          {task.progress > 0 && (
            <div style={{ margin: '12px 0 4px' }}>
              <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                Progress: {task.progress}%
              </span>
              <div style={{ marginTop: 4 }}>
                <ProgressBar value={task.progress} />
              </div>
            </div>
          )}

          {task.notes && (
            <div style={{ marginTop: 16 }}>
              <p style={{ margin: '0 0 6px', fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)', textTransform: 'uppercase' }}>
                Goals
              </p>
              {preview ? (
                <div className={styles.markdownBody} dangerouslySetInnerHTML={{ __html: preview.notes_html }} />
              ) : (
                <p className={styles.detailDescription}>{task.notes}</p>
              )}
            </div>
          )}

          {task.outcome && (
            <div style={{ marginTop: 16 }}>
              <p style={{ margin: '0 0 6px', fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)', textTransform: 'uppercase' }}>
                Hasil / Outcome
              </p>
              {preview ? (
                <div className={styles.markdownBody} dangerouslySetInnerHTML={{ __html: preview.outcome_html }} />
              ) : (
                <p className={styles.detailDescription}>{task.outcome}</p>
              )}
            </div>
          )}

          <AttachmentPanel entityType="task" entityId={task.id} />
        </div>
      )}

      <EditModal ref={editModalRef} open={editOpen} title="Edit Task" isDirty={editDirty} onClose={() => setEditOpen(false)}>
        {task && (
          <TaskForm
            key={task.id}
            initial={task}
            projects={projects}
            twoColumn
            saveAndClose
            onDirtyChange={setEditDirty}
            onSavedStayOpen={() => onMutate('Task berhasil disimpan')}
            onSuccess={() => { setEditOpen(false); onMutate('Task berhasil disimpan') }}
            onCancel={() => editModalRef.current?.requestClose()}
          />
        )}
      </EditModal>

      <Modal open={deleteOpen} title="Hapus Task" onClose={() => setDeleteOpen(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <p style={{ margin: 0, fontSize: 'var(--font-size-sm)' }}>
            Hapus task <strong>{task?.title}</strong>? Tindakan ini tidak dapat dibatalkan.
          </p>
          <div className={styles.formActions}>
            <Button variant="secondary" onClick={() => setDeleteOpen(false)} disabled={deleting}>Batal</Button>
            <Button variant="danger" onClick={handleDelete} disabled={deleting}>
              {deleting ? 'Menghapus…' : 'Hapus Task'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
