import { useNavigate } from 'react-router-dom'
import { useApiData } from '../../hooks/useApiData'
import { notesApi } from '../../api/notes'
import type { Note } from '../../api/notes'
import { NoteForm } from './NoteForm'
import { useToast } from '../../components/Toast/Toast'
import { type ContentMode, MODE_COPY, listPath, detailPath } from './notesShared'
import styles from './ardnotes.module.css'
import { usePageTitle } from '../../shell/ShellTitleContext'

interface Props {
  mode: ContentMode
}

export function NoteNew({ mode }: Props) {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const copy = MODE_COPY[mode]
  usePageTitle('Ardnotes', undefined, `${copy.newTitle} — Ardnotes`)

  const [bootstrapState] = useApiData(
    (sig) => notesApi.listCategories(sig),
    [],
  )
  const categories = bootstrapState.status === 'ok' ? bootstrapState.data.note_categories : []

  function onSuccess(note: Note) {
    showToast(mode === 'blog' ? 'Artikel berhasil disimpan' : 'Catatan berhasil disimpan', 'success')
    navigate(detailPath(mode, note.id))
  }

  return (
    <div className={styles.detailWrap}>
      <a href={listPath(mode)} onClick={e => { e.preventDefault(); navigate(listPath(mode)) }} className={styles.backLink}>
        ← Kembali ke daftar
      </a>
      <div className={styles.pageHeader}>
        <h2 className={styles.pageTitle}>{copy.newTitle}</h2>
      </div>
      <NoteForm
        mode={mode}
        categories={categories}
        onSuccess={onSuccess}
        onCancel={() => navigate(listPath(mode))}
      />
    </div>
  )
}
