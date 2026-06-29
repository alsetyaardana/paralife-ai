import styles from './Badge.module.css'

export type BadgeColor = 'default' | 'success' | 'warning' | 'danger' | 'info' | 'workspace' | 'ardspace' | 'finance' | 'ardnotes'

interface BadgeProps {
  children: React.ReactNode
  color?: BadgeColor
}

export function Badge({ children, color = 'default' }: BadgeProps) {
  return <span className={[styles.badge, styles[color]].join(' ')}>{children}</span>
}
