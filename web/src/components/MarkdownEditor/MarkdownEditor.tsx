import { useRef, useState } from 'react'
import { Bold, Heading2, Image as ImageIcon, Italic, List, Quote } from 'lucide-react'
import { attachmentsApi } from '../../api/attachments'
import type { AttachmentEntityType } from '../../api/attachments'
import { useToast } from '../Toast/Toast'
import styles from './MarkdownEditor.module.css'

interface Props {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  rows?: number
  textAreaClassName?: string
  /** Omit both to hide the image-upload button entirely (e.g. a field that
   * isn't rendered as markdown anywhere). Pass entityType with entityId=null
   * to show the button disabled with a "save first" hint. */
  entityType?: AttachmentEntityType
  entityId?: number | null
}

export function MarkdownEditor({ value, onChange, placeholder, rows = 10, textAreaClassName, entityType, entityId }: Props) {
  const { showToast } = useToast()
  const [uploadingImage, setUploadingImage] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const imageFileRef = useRef<HTMLInputElement>(null)
  const canUploadImage = !!entityType && entityId != null

  // Wraps the current selection with markup (e.g. "**" for bold), or inserts
  // a placeholder at the cursor when nothing is selected, then restores
  // focus/selection so the user can keep typing without hunting for the
  // cursor again.
  function applyMarkup(before: string, after: string = before, placeholderText = '') {
    const el = textareaRef.current
    if (!el) return
    const start = el.selectionStart
    const end = el.selectionEnd
    const selected = value.slice(start, end) || placeholderText
    const next = value.slice(0, start) + before + selected + after + value.slice(end)
    onChange(next)
    requestAnimationFrame(() => {
      el.focus()
      const cursor = start + before.length + selected.length + after.length
      el.setSelectionRange(cursor, cursor)
    })
  }

  // Prefixes each selected line (or the current line) with a line-level
  // marker such as "## " or "- ".
  function applyLinePrefix(prefix: string) {
    const el = textareaRef.current
    if (!el) return
    const start = el.selectionStart
    const end = el.selectionEnd
    const lineStart = value.lastIndexOf('\n', start - 1) + 1
    const lineEnd = end === start ? (value.indexOf('\n', start) === -1 ? value.length : value.indexOf('\n', start)) : end
    const block = value.slice(lineStart, lineEnd)
    const prefixed = block.split('\n').map(line => (line.startsWith(prefix) ? line : prefix + line)).join('\n')
    const next = value.slice(0, lineStart) + prefixed + value.slice(lineEnd)
    onChange(next)
    requestAnimationFrame(() => {
      el.focus()
      const cursor = lineStart + prefixed.length
      el.setSelectionRange(cursor, cursor)
    })
  }

  async function handleImageUpload() {
    const file = imageFileRef.current?.files?.[0]
    if (!file || !entityType || entityId == null) return
    setUploadingImage(true)
    try {
      const attachment = await attachmentsApi.upload(entityType, entityId, file)
      const el = textareaRef.current
      const markdown = `![${attachment.id}](${attachment.preview_url})\n`
      if (el) {
        const start = el.selectionStart
        const next = value.slice(0, start) + markdown + value.slice(start)
        onChange(next)
        requestAnimationFrame(() => {
          el.focus()
          const cursor = start + markdown.length
          el.setSelectionRange(cursor, cursor)
        })
      } else {
        onChange(value + (value.endsWith('\n') || !value ? '' : '\n') + markdown)
      }
      showToast('Gambar berhasil diunggah dan disisipkan', 'success')
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Gagal mengunggah gambar', 'error')
    } finally {
      setUploadingImage(false)
      if (imageFileRef.current) imageFileRef.current.value = ''
    }
  }

  return (
    <div className={styles.root}>
      <div className={styles.toolbar}>
        <button type="button" className={styles.toolbarBtn} title="Bold" onClick={() => applyMarkup('**', '**', 'teks tebal')}>
          <Bold size={14} />
        </button>
        <button type="button" className={styles.toolbarBtn} title="Italic" onClick={() => applyMarkup('*', '*', 'teks miring')}>
          <Italic size={14} />
        </button>
        <button type="button" className={styles.toolbarBtn} title="Heading" onClick={() => applyLinePrefix('## ')}>
          <Heading2 size={14} />
        </button>
        <button type="button" className={styles.toolbarBtn} title="Daftar" onClick={() => applyLinePrefix('- ')}>
          <List size={14} />
        </button>
        <button type="button" className={styles.toolbarBtn} title="Kutipan" onClick={() => applyLinePrefix('> ')}>
          <Quote size={14} />
        </button>
        {entityType && (
          <>
            <span className={styles.toolbarSep} />
            <input
              ref={imageFileRef}
              type="file"
              accept="image/*"
              className={styles.toolbarFileInput}
              onChange={handleImageUpload}
              disabled={uploadingImage || !canUploadImage}
            />
            <button
              type="button"
              className={styles.toolbarBtn}
              title={canUploadImage ? 'Sisipkan gambar' : 'Simpan dulu sebelum menambah gambar'}
              disabled={uploadingImage || !canUploadImage}
              onClick={() => imageFileRef.current?.click()}
            >
              <ImageIcon size={14} />
            </button>
          </>
        )}
      </div>
      <textarea
        ref={textareaRef}
        className={textAreaClassName}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        rows={rows}
      />
    </div>
  )
}
