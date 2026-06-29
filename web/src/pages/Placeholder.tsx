import { PageTitle } from '../shell/ShellTitleContext'
import styles from './Placeholder.module.css'

interface PlaceholderProps {
  title: string
  description?: string
}

export function Placeholder({ title, description }: PlaceholderProps) {
  return (
    <>
      <PageTitle title={title} />
      <div className={styles.root}>
        <div className={styles.card}>
          <p className={styles.title}>{title}</p>
          <p className={styles.desc}>
            {description ?? 'Modul ini belum dimigrasi ke klien React. Saat ini masih tersedia di tampilan lama Paralife Web.'}
          </p>
        </div>
      </div>
    </>
  )
}
