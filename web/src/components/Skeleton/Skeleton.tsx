import styles from './Skeleton.module.css'

interface SkeletonProps {
  width?: string | number
  height?: string | number
  radius?: string
}

export function Skeleton({ width, height = 16, radius }: SkeletonProps) {
  return (
    <span
      className={styles.skeleton}
      style={{
        width: width ?? '100%',
        height,
        borderRadius: radius ?? 'var(--radius-sm)',
      }}
      aria-hidden
    />
  )
}

export function SkeletonRow({ cols = 4 }: { cols?: number }) {
  return (
    <div className={styles.row}>
      {Array.from({ length: cols }).map((_, i) => (
        <Skeleton key={i} width={i === 0 ? '40%' : `${60 / (cols - 1)}%`} />
      ))}
    </div>
  )
}
