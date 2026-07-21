import { Badge } from '../components/Badge/Badge'

// ── Status labels ─────────────────────────────────────────────────────────────

export const PROJECT_STATUS_LABELS: Record<string, string> = {
  active: 'Aktif', done: 'Selesai', archived: 'Diarsipkan',
}
export const TASK_STATUS_LABELS: Record<string, string> = {
  todo: 'Siap Dikerjakan', pending: 'Menunggu', doing: 'Dikerjakan', deferred: 'Tertunda', done: 'Selesai', archived: 'Diarsipkan',
}

/** Short helper text shown under the status select so Todo and Pending
 * (and every other status) read as distinct, non-overlapping concepts. */
export const TASK_STATUS_HELPER: Record<string, string> = {
  todo: 'Dapat mulai dikerjakan kapan saja.',
  pending: 'Menunggu pihak lain, informasi, approval, atau dependency.',
  doing: 'Sedang dikerjakan sekarang.',
  deferred: 'Sengaja ditunda dari jadwal atau rencana sebelumnya.',
  done: 'Sudah selesai, menunggu direview/dilaporkan.',
  archived: 'Sudah keluar dari workflow aktif, disimpan sebagai historical record.',
}
// Canonical Type taxonomy (M5A). Selectable via ACTIVITY_TYPE_OPTIONS below.
// Legacy/raw stored values (web + Android defaults) are mapped to the same
// labels here for display only — stored data is not migrated, so old
// records keep their original activity_type value in the database.
export const ACTIVITY_TYPE_LABELS: Record<string, string> = {
  task: 'Task',
  project: 'Project',
  meeting: 'Meeting',
  research: 'Research',
  learning: 'Learning',
  documentation: 'Documentation',
  review: 'Review',
  planning: 'Planning',
  routine: 'Routine',
  // legacy aliases (display mapping only, not selectable)
  general_task: 'Task',
  unknown_task: 'Task',
  android_task: 'Task',
  android_activity: 'Task',
  deep_work: 'Task',
  admin: 'Task',
  creative: 'Task',
  design: 'Documentation',
}

export const ACTIVITY_TYPE_OPTIONS = [
  { value: 'task', label: 'Task' },
  { value: 'project', label: 'Project' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'research', label: 'Research' },
  { value: 'learning', label: 'Learning' },
  { value: 'documentation', label: 'Documentation' },
  { value: 'review', label: 'Review' },
  { value: 'planning', label: 'Planning' },
  { value: 'routine', label: 'Routine' },
]
export const QUADRANT_LABELS: Record<string, string> = {
  Q1: 'Q1 — Kerjakan Sekarang',
  Q2: 'Q2 — Jadwalkan',
  Q3: 'Q3 — Delegasikan & Monitor',
  Q4: 'Q4 — Kurangi / Abaikan',
}
export const QUADRANT_SHORT: Record<string, string> = {
  Q1: 'Q1', Q2: 'Q2', Q3: 'Delegasi', Q4: 'Q4',
}
export const QUADRANT_HELPER: Record<string, string> = {
  Q1: 'Mendesak & Penting',
  Q2: 'Tidak Mendesak & Penting',
  Q3: 'Dikerjakan orang lain, tetap dipantau',
  Q4: 'Tidak Mendesak & Tidak Penting',
}
export const CADENCE_LABELS: Record<string, string> = {
  daily: 'Harian', weekly: 'Mingguan', weekday: 'Hari Kerja', custom: 'Kustom',
}
export const AREA_STATUS_LABELS: Record<string, string> = {
  active: 'Aktif', paused: 'Jeda', archived: 'Diarsipkan',
}

// ── Status options for Select ─────────────────────────────────────────────────

export const PROJECT_STATUS_OPTIONS = [
  { value: '', label: 'Semua status' },
  { value: 'active', label: 'Aktif' },
  { value: 'done', label: 'Selesai' },
  { value: 'archived', label: 'Diarsipkan' },
]
export const TASK_STATUS_OPTIONS = [
  { value: '', label: 'Semua status' },
  { value: 'todo', label: 'Siap Dikerjakan' },
  { value: 'pending', label: 'Menunggu' },
  { value: 'doing', label: 'Dikerjakan' },
  { value: 'deferred', label: 'Tertunda' },
  { value: 'done', label: 'Selesai' },
  { value: 'archived', label: 'Diarsipkan' },
]
export const QUADRANT_OPTIONS = [
  { value: '', label: 'Semua kuadran' },
  { value: 'Q1', label: 'Q1 — Kerjakan Sekarang' },
  { value: 'Q2', label: 'Q2 — Jadwalkan' },
  { value: 'Q3', label: 'Q3 — Delegasikan & Monitor' },
  { value: 'Q4', label: 'Q4 — Kurangi / Abaikan' },
]

// ── Formatting ────────────────────────────────────────────────────────────────

export function fmtDate(d: string | null | undefined): string {
  if (!d) return '—'
  try {
    const parsed = new Date(d + 'T00:00:00')
    // toLocaleDateString() never throws on an unparseable date — it silently
    // returns the literal string "Invalid Date" instead. Callers passing a
    // full ISO datetime (e.g. published_at) rather than a plain YYYY-MM-DD
    // date would otherwise render that string verbatim to the user.
    if (Number.isNaN(parsed.getTime())) return '—'
    return parsed.toLocaleDateString('id-ID', {
      day: 'numeric', month: 'short', year: 'numeric',
    })
  } catch { return '—' }
}

export function fmtMinutes(m: number): string {
  if (!m) return '—'
  if (m < 60) return `${m}m`
  return `${Math.floor(m / 60)}j ${m % 60 ? (m % 60) + 'm' : ''}`.trim()
}

export function today(): string {
  return new Date().toISOString().slice(0, 10)
}

// ── Badge components ──────────────────────────────────────────────────────────

export function TaskStatusBadge({ status }: { status: string }) {
  const color = status === 'done' ? 'success'
    : status === 'doing' ? 'info'
    : status === 'archived' ? 'default'
    : status === 'deferred' ? 'danger'
    : status === 'pending' ? 'warning'
    : 'default' // todo
  return <Badge color={color}>{TASK_STATUS_LABELS[status] ?? status}</Badge>
}

/** Renders the deferred-date context line for an item with status === 'deferred'.
 * e.g. "Tertunda dari 10 Juli 2026 ke 15 Juli 2026" or
 * "Tertunda sejak 10 Juli 2026 — belum dijadwalkan ulang". */
export function DeferredInfo({ originalScheduledDate, rescheduledDate }: {
  originalScheduledDate?: string | null
  rescheduledDate?: string | null
}) {
  if (!originalScheduledDate) return null
  if (rescheduledDate) {
    return <span>Tertunda dari {fmtDate(originalScheduledDate)} ke {fmtDate(rescheduledDate)}</span>
  }
  return <span>Tertunda sejak {fmtDate(originalScheduledDate)} — belum dijadwalkan ulang</span>
}

export function ProjectStatusBadge({ status }: { status: string }) {
  const color = status === 'active' ? 'info' : status === 'done' ? 'success' : 'default'
  return <Badge color={color}>{PROJECT_STATUS_LABELS[status] ?? status}</Badge>
}

export function QuadrantBadge({ quadrant }: { quadrant: string }) {
  const color = quadrant === 'Q1' ? 'danger' : quadrant === 'Q2' ? 'info' : quadrant === 'Q3' ? 'warning' : 'default'
  return <Badge color={color}>{quadrant}</Badge>
}

export function AreaStatusBadge({ status }: { status: string }) {
  const color = status === 'active' ? 'success' : status === 'paused' ? 'warning' : 'default'
  return <Badge color={color}>{AREA_STATUS_LABELS[status] ?? status}</Badge>
}

// ── Progress bar ──────────────────────────────────────────────────────────────

export function ProgressBar({ value }: { value: number }) {
  return (
    <div style={{ background: 'var(--color-border)', borderRadius: 4, height: 6, minWidth: 60 }}>
      <div style={{
        background: value >= 100 ? 'var(--color-success)' : 'var(--color-primary)',
        borderRadius: 4,
        height: 6,
        width: `${Math.min(100, value)}%`,
        transition: 'width .2s',
      }} />
    </div>
  )
}
