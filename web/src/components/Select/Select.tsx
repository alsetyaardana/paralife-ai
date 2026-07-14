import React from 'react'
import styles from './Select.module.css'

interface SelectOption {
  value: string
  label: string
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  options: SelectOption[]
  error?: string
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, options, error, id, className, ...rest },
  ref,
) {
  const generatedId = React.useId()
  const selectId = id ?? generatedId
  const errorId = error ? `${selectId}-error` : undefined

  return (
    <div className={styles.wrapper}>
      {label && <label className={styles.label} htmlFor={selectId}>{label}</label>}
      <select
        ref={ref}
        id={selectId}
        aria-describedby={errorId}
        aria-invalid={error ? true : undefined}
        className={[styles.select, error ? styles.selectError : '', className].filter(Boolean).join(' ')}
        {...rest}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
      {error && <span id={errorId} className={styles.error}>{error}</span>}
    </div>
  )
})
