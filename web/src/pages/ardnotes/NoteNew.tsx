import { useNavigate } from 'react-router-dom'
import { useApiData } from '../../hooks/useApiData'
import { notesApi } from '../../api/notes'
import type { Note } from '../../api/notes'
import { NoteForm } from './NoteForm'
import { useToast } from '../../components/Toast/Toast'
import styles from './ardnotes.module.css'

export function NoteNew() {
  const navigate = useNavigate()
  const { showToast } = useToast()

  const [bootstrapState] = useApiData(
    (sig) => notesApi.listCategories(sig),
    [],
  )
  const categories = bootstrapState.status === 'ok' ? bootstrapState.data.note_categories : []

  function onSuccess(note: Note) {
    showToast('Catatan berhasil disimpan', 'success')
    navigate(`/app/ardnotes/${note.id}`)
  }

  return (
    <div className={styles.detailWrap}>
      <a href="/app/ardnotes" onClick={e => { e.preventDefault(); navigate('/app/ardnotes') }} className={styles.backLink}>
        ← Kembali ke daftar
      </a>
      <div className={styles.pageHeader}>
        <h2 className={styles.pageTitle}>Tulis Catatan Baru</h2>
      </div>
      <NoteForm
        categories={categories}
        onSuccess={onSuccess}
        onCancel={() => navigate('/app/ardnotes')}
      />
    </div>
  )
}
