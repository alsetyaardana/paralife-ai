import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import styles from './EditModal.module.css'

interface EditModalProps {
  open: boolean
  title: string
  /** Whether the form inside has unsaved changes. When true, closing
   * (Escape, backdrop click, or the X button) asks for confirmation instead
   * of discarding input silently. */
  isDirty: boolean
  onClose: () => void
  children: React.ReactNode
}

const FOCUSABLE_SELECTOR = 'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function EditModal({ open, title, isDirty, onClose, children }: EditModalProps) {
  const [confirmingClose, setConfirmingClose] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!open) {
      setConfirmingClose(false)
      return
    }
    previousFocusRef.current = document.activeElement as HTMLElement | null
    const firstFocusable = bodyRef.current?.querySelector<HTMLElement>(FOCUSABLE_SELECTOR)
    firstFocusable?.focus()
    return () => {
      previousFocusRef.current?.focus?.()
    }
  }, [open])

  function attemptClose() {
    if (isDirty) {
      setConfirmingClose(true)
    } else {
      onClose()
    }
  }

  useEffect(() => {
    if (!open) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation()
        attemptClose()
        return
      }
      if (e.key === 'Tab') {
        const container = containerRef.current
        if (!container) return
        const focusable = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
          (el) => el.offsetParent !== null,
        )
        if (focusable.length === 0) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => document.removeEventListener('keydown', onKeyDown, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isDirty])

  if (!open) return null

  return createPortal(
    <div className={styles.backdrop} onMouseDown={(e) => { if (e.target === e.currentTarget) attemptClose() }}>
      <div
        ref={containerRef}
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className={styles.header}>
          <span className={styles.title}>{title}</span>
          <button className={styles.close} onClick={attemptClose} aria-label="Tutup">
            <X size={18} />
          </button>
        </div>
        <div ref={bodyRef} className={styles.body}>{children}</div>

        {confirmingClose && (
          <div className={styles.confirmOverlay}>
            <div className={styles.confirmBox} role="alertdialog" aria-modal="true" aria-label="Konfirmasi tutup">
              <p className={styles.confirmText}>Perubahan belum disimpan. Tutup tanpa menyimpan?</p>
              <div className={styles.confirmActions}>
                <button className={styles.confirmSecondary} onClick={() => setConfirmingClose(false)}>
                  Tetap Mengedit
                </button>
                <button className={styles.confirmPrimary} onClick={() => { setConfirmingClose(false); onClose() }}>
                  Tutup Tanpa Menyimpan
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
