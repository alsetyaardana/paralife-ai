import React from 'react'
import styles from './Table.module.css'

interface Column<T> {
  key: string
  header: string
  width?: string
  align?: 'left' | 'right' | 'center'
  render: (row: T, index: number) => React.ReactNode
}

interface TableProps<T> {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T, index: number) => string | number
  onRowClick?: (row: T) => void
  selectedKeys?: Set<string | number>
  onSelectRow?: (key: string | number, selected: boolean) => void
  onSelectAll?: (selected: boolean) => void
  emptyState?: React.ReactNode
}

export function Table<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  selectedKeys,
  onSelectRow,
  onSelectAll,
  emptyState,
}: TableProps<T>) {
  const hasSelection = !!onSelectRow
  const allSelected = hasSelection && rows.length > 0 && rows.every((r, i) => selectedKeys?.has(rowKey(r, i)))

  return (
    <div className={styles.wrapper}>
      <table className={styles.table}>
        <thead className={styles.thead}>
          <tr>
            {hasSelection && (
              <th className={[styles.th, styles.checkCol].join(' ')}>
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={(e) => onSelectAll?.(e.target.checked)}
                  aria-label="Pilih semua"
                />
              </th>
            )}
            {columns.map((col) => (
              <th
                key={col.key}
                className={styles.th}
                style={{ width: col.width, textAlign: col.align ?? 'left' }}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length + (hasSelection ? 1 : 0)} className={styles.emptyCell}>
                {emptyState}
              </td>
            </tr>
          ) : (
            rows.map((row, index) => {
              const key = rowKey(row, index)
              const isSelected = selectedKeys?.has(key) ?? false
              return (
                <tr
                  key={key}
                  className={[styles.tr, onRowClick ? styles.clickable : '', isSelected ? styles.selected : ''].join(' ')}
                  onClick={() => onRowClick?.(row)}
                >
                  {hasSelection && (
                    <td className={[styles.td, styles.checkCol].join(' ')} onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={(e) => onSelectRow(key, e.target.checked)}
                        aria-label="Pilih baris"
                      />
                    </td>
                  )}
                  {columns.map((col) => (
                    <td key={col.key} className={styles.td} style={{ textAlign: col.align ?? 'left' }}>
                      {col.render(row, index)}
                    </td>
                  ))}
                </tr>
              )
            })
          )}
        </tbody>
      </table>
    </div>
  )
}
