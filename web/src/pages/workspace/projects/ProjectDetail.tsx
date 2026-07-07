import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, Edit2, Trash2, Plus } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { useGoBack } from '../../../hooks/useGoBack'
import { projectsApi } from '../../../api/workspace'
import type { Task } from '../../../api/workspace'
import { Button } from '../../../components/Button/Button'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { SkeletonRow } from '../../../components/Skeleton/Skeleton'
import { Drawer } from '../../../components/Drawer/Drawer'
import { Modal } from '../../../components/Modal/Modal'
import { useToast } from '../../../components/Toast/Toast'
import {
  ProjectStatusBadge, TaskStatusBadge, QuadrantBadge, fmtDate,
} from '../../domainUtils'
import { ProjectForm } from './ProjectForm'
import { TaskForm } from '../tasks/TaskForm'
import { useModule, moduleBasePath } from '../ModuleContext'
import styles from '../workspace.module.css'

export function ProjectDetail() {
  const { projectId } = useParams<{ projectId: string }>()
  const navigate = useNavigate()
  const module = useModule()
  const base = moduleBasePath(module)
  const goBack = useGoBack(`${base}/projects`)
  const { showToast } = useToast()
  const [rev, setRev] = useState(0)
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [addTaskOpen, setAddTaskOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const [projectState, reload] = useApiData(
    (sig) => projectsApi.get(Number(projectId), sig),
    [projectId, rev],
  )

  const project = projectState.status === 'ok' ? projectState.data : null

  async function handleDelete() {
    setDeleting(true)
    try {
      await projectsApi.delete(Number(projectId))
      showToast('Proyek berhasil dihapus', 'success')
      navigate(`${base}/projects`)
    } catch {
      showToast('Gagal menghapus proyek', 'error')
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
            <ArrowLeft size={14} /> Proyek
          </Button>
          {project && (
            <div className={styles.breadcrumb}>
              <span className={styles.breadcrumbSep}>/</span>
              <span>{project.name}</span>
            </div>
          )}
        </div>
        {project && (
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

      {projectState.status === 'loading' && (
        <div>{Array.from({ length: 4 }).map((_, i) => <SkeletonRow key={i} cols={3} />)}</div>
      )}

      {projectState.status === 'error' && (
        <ErrorState message={projectState.message} onRetry={reload} />
      )}

      {project && (
        <>
          <div className={styles.detailCard}>
            <h2 className={styles.detailTitle}>{project.name}</h2>
            <div className={styles.detailMeta}>
              <div className={styles.detailMetaItem}>
                <span className={styles.detailMetaLabel}>Status</span>
                <ProjectStatusBadge status={project.status} />
              </div>
              <div className={styles.detailMetaItem}>
                <span className={styles.detailMetaLabel}>Deadline</span>
                <span className={styles.detailMetaValue}>{fmtDate(project.deadline)}</span>
              </div>
              <div className={styles.detailMetaItem}>
                <span className={styles.detailMetaLabel}>Total Task</span>
                <span className={styles.detailMetaValue}>{project.tasks.length}</span>
              </div>
            </div>
            {project.description && (
              <p className={styles.detailDescription}>{project.description}</p>
            )}
          </div>

          <div>
            <div className={styles.sectionHeader}>
              <h3 className={styles.sectionTitle}>
                Task ({project.tasks.filter(t => t.status !== 'done' && t.status !== 'archived').length} aktif)
              </h3>
              <Button variant="secondary" size="sm" onClick={() => setAddTaskOpen(true)}>
                <Plus size={13} /> Tambah Task
              </Button>
            </div>

            {project.tasks.length === 0 ? (
              <div style={{ padding: '24px 0', color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sm)' }}>
                Belum ada task di proyek ini.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {project.tasks.map((task: Task) => (
                  <div
                    key={task.id}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 12,
                      padding: '10px 14px',
                      background: 'var(--color-surface)',
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-sm)',
                      cursor: 'pointer',
                    }}
                    onClick={() => navigate(`${base}/tasks/${task.id}`)}
                  >
                    <span style={{ flex: 1, fontWeight: 500, fontSize: 'var(--font-size-sm)' }}>{task.title}</span>
                    {task.quadrant && <QuadrantBadge quadrant={task.quadrant} />}
                    <TaskStatusBadge status={task.status} />
                    {task.deadline && (
                      <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--color-text-muted)' }}>
                        {fmtDate(task.deadline)}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      <Drawer open={editOpen} title="Edit Proyek" onClose={() => setEditOpen(false)}>
        {project && (
          <ProjectForm
            initial={project}
            onSuccess={() => { setEditOpen(false); onMutate('Proyek berhasil diperbarui') }}
            onCancel={() => setEditOpen(false)}
          />
        )}
      </Drawer>

      <Drawer open={addTaskOpen} title="Tambah Task" onClose={() => setAddTaskOpen(false)}>
        {project && (
          <TaskForm
            projects={[project]}
            defaultProjectId={project.id}
            onSuccess={() => { setAddTaskOpen(false); onMutate('Task berhasil ditambahkan') }}
            onCancel={() => setAddTaskOpen(false)}
          />
        )}
      </Drawer>

      <Modal open={deleteOpen} title="Hapus Proyek" onClose={() => setDeleteOpen(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <p style={{ margin: 0, fontSize: 'var(--font-size-sm)' }}>
            Hapus proyek <strong>{project?.name}</strong>? Semua task terkait juga akan terpengaruh.
            Tindakan ini tidak dapat dibatalkan.
          </p>
          <div className={styles.formActions}>
            <Button variant="secondary" onClick={() => setDeleteOpen(false)} disabled={deleting}>Batal</Button>
            <Button variant="danger" onClick={handleDelete} disabled={deleting}>
              {deleting ? 'Menghapus…' : 'Hapus Proyek'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
