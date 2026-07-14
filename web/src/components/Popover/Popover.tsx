import React, { useEffect, useRef } from 'react'
import styles from './Popover.module.css'

interface PopoverProps {
  open: boolean
  onClose: () => void
  anchorLabel: string
  children: React.ReactNode
}

/** Small anchored overlay panel for secondary/overflow controls (e.g. "More
 * Filters"). Not a full dialog — no focus trap, just click-outside/Escape
 * close, positioned relative to its wrapping parent. */
export function Popover({ open, onClose, anchorLabel, children }: PopoverProps) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('mousedown', onClickOutside)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('mousedown', onClickOutside)
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div ref={ref} className={styles.panel} role="dialog" aria-label={anchorLabel}>
      {children}
    </div>
  )
}
