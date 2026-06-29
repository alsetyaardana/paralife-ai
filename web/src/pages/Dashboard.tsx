import { LayoutDashboard } from 'lucide-react'
import { PageTitle } from '../shell/ShellTitleContext'
import styles from './Dashboard.module.css'

const MODULES = [
  { label: 'Workspace', desc: 'Proyek dan tugas kerja' },
  { label: 'Ardspace', desc: 'Proyek dan tugas personal' },
  { label: 'Finance', desc: 'Akun dan transaksi keuangan' },
  { label: 'Ardnotes', desc: 'Catatan dan blog' },
  { label: 'Areas & Routines', desc: 'Area hidup dan rutinitas' },
  { label: 'Worknowledge', desc: 'Aset dan referensi' },
]

export function Dashboard() {
  return (
    <>
      <PageTitle title="Dashboard" />
      <div className={styles.root}>
        <section className={styles.welcome}>
          <LayoutDashboard size={24} className={styles.welcomeIcon} />
          <div>
            <h2 className={styles.welcomeTitle}>Selamat datang di Paralife Web</h2>
            <p className={styles.welcomeDesc}>
              Ini adalah klien manajemen penuh. Migrasi modul ke React sedang berjalan secara bertahap.
            </p>
          </div>
        </section>

        <section>
          <h3 className={styles.sectionTitle}>Status modul</h3>
          <div className={styles.moduleGrid}>
            {MODULES.map((m) => (
              <div key={m.label} className={styles.moduleCard}>
                <p className={styles.moduleLabel}>{m.label}</p>
                <p className={styles.moduleDesc}>{m.desc}</p>
                <span className={styles.moduleBadge}>Placeholder</span>
              </div>
            ))}
          </div>
        </section>

        <div className={styles.notice}>
          <p>
            Tampilan lama Paralife Web tetap aktif di <strong>route root</strong>. Modul React baru ada di
            {' '}<code>/app/*</code>. Finance Transactions menggunakan data fixture — backend dijadwalkan pada M16/M17.
          </p>
        </div>
      </div>
    </>
  )
}
