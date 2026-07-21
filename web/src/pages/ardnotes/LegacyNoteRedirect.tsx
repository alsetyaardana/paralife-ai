import { Navigate, useParams } from 'react-router-dom'
import { useApiData } from '../../hooks/useApiData'
import { notesApi } from '../../api/notes'
import { ErrorState } from '../../components/ErrorState/ErrorState'
import { SkeletonRow } from '../../components/Skeleton/Skeleton'
import { contentModeOf, detailPath } from './notesShared'

/** Backward compatibility for pre-split deep links: /app/ardnotes/{id}
 * fetches the record once and forwards to the Notes or Blog detail route
 * decided by its entry_type. Uses `replace` so browser Back never loops
 * through this resolver. */
export function LegacyNoteRedirect() {
  const { noteId } = useParams<{ noteId: string }>()

  const [noteState, reload] = useApiData(
    (sig) => notesApi.get(Number(noteId), sig),
    [noteId],
  )

  if (noteState.status === 'loading') {
    return <div>{Array.from({ length: 3 }).map((_, i) => <SkeletonRow key={i} cols={3} />)}</div>
  }
  if (noteState.status === 'error') {
    return <ErrorState message={noteState.message} onRetry={reload} />
  }
  const note = noteState.data
  return <Navigate to={detailPath(contentModeOf(note.entry_type), note.id)} replace />
}
