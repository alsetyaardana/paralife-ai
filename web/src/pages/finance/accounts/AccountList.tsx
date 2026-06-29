import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useApiData } from '../../../hooks/useApiData'
import { financeAccounts } from '../../../api/finance'
import type { Account } from '../../../api/finance'
import { Button } from '../../../components/Button/Button'
import { EmptyState } from '../../../components/EmptyState/EmptyState'
import { ErrorState } from '../../../components/ErrorState/ErrorState'
import { Drawer } from '../../../components/Drawer/Drawer'
import { useToast } from '../../../components/Toast/Toast'
import { formatIDR, ACCOUNT_TYPE_LABELS } from '../financeUtils'
import { AccountForm } from './AccountForm'
import styles from './AccountList.module.css'

export function AccountList() {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [addOpen, setAddOpen] = useState(false)
  const [rev, setRev] = useState(0)

  const [accountsState, reload] = useApiData((sig) => financeAccounts.list(sig), [rev])
  const accounts = accountsState.status === 'ok' ? accountsState.data : []

  const active = accounts.filter(a => a.is_active)
  const archived = accounts.filter(a => !a.is_active)

  return (
    <div className={styles.root}>
      <div className={styles.header}>
        <div>
          <h2 className={styles.title}>Akun</h2>
          {accountsState.status === 'ok' && (
            <p className={styles.subtitle}>{active.length} akun aktif</p>
          )}
        </div>
        <Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>
          <Plus size={14} /> Tambah Akun
        </Button>
      </div>

      {accountsState.status === 'loading' && <p className={styles.loading}>Memuat…</p>}
      {accountsState.status === 'error' && <ErrorState message={accountsState.message} onRetry={reload} />}

      {accountsState.status === 'ok' && active.length === 0 && (
        <EmptyState
          title="Belum ada akun"
          description="Tambah akun keuangan untuk mulai mencatat transaksi."
          action={<Button variant="primary" size="sm" onClick={() => setAddOpen(true)}>+ Tambah Akun</Button>}
        />
      )}

      {active.length > 0 && (
        <div className={styles.grid}>
          {active.map(acc => (
            <AccountCard key={acc.id} account={acc} onClick={() => navigate(`/app/finance/accounts/${acc.id}`)} />
          ))}
        </div>
      )}

      {archived.length > 0 && (
        <div className={styles.archivedSection}>
          <h3 className={styles.sectionLabel}>Diarsipkan ({archived.length})</h3>
          <div className={styles.grid}>
            {archived.map(acc => (
              <AccountCard key={acc.id} account={acc} onClick={() => navigate(`/app/finance/accounts/${acc.id}`)} archived />
            ))}
          </div>
        </div>
      )}

      <Drawer open={addOpen} title="Tambah Akun" onClose={() => setAddOpen(false)} width="440px">
        <AccountForm
          onSuccess={() => {
            setAddOpen(false)
            setRev(r => r + 1)
            showToast('Akun berhasil ditambahkan', 'success')
          }}
          onCancel={() => setAddOpen(false)}
        />
      </Drawer>
    </div>
  )
}

function AccountCard({
  account, onClick, archived,
}: { account: Account; onClick: () => void; archived?: boolean }) {
  return (
    <button
      className={[styles.card, archived ? styles.cardArchived : ''].join(' ')}
      style={{ borderLeftColor: account.color || 'var(--color-primary)' }}
      onClick={onClick}
    >
      <div className={styles.cardHeader}>
        <span className={styles.cardName}>{account.name}</span>
        <span className={styles.cardType}>{ACCOUNT_TYPE_LABELS[account.account_type] ?? account.account_type}</span>
      </div>
      <div className={styles.cardBalance}>{formatIDR(account.balance)}</div>
      {account.currency !== 'IDR' && (
        <div className={styles.cardCurrency}>{account.currency}</div>
      )}
    </button>
  )
}
