import { AlertCircle } from 'lucide-react'
import { Button } from '../Button/Button'
import styles from './ErrorState.module.css'

interface ErrorStateProps {
  message?: string
  onRetry?: () => void
}

export function ErrorState({ message = 'Terjadi kesalahan.', onRetry }: ErrorStateProps) {
  return (
    <div className={styles.root}>
      <AlertCircle size={32} className={styles.icon} />
      <p className={styles.message}>{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Coba lagi
        </Button>
      )}
    </div>
  )
}
