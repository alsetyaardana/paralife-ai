import React, { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button } from '../../components/Button/Button'
import { Input } from '../../components/Input/Input'
import { login } from '../../api/auth'
import { ApiError } from '../../api/client'
import { safeNextPath } from '../../session/safeRedirect'
import styles from './LoginPage.module.css'

export function LoginPage() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searchParams] = useSearchParams()

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (loading) return
    setLoading(true)
    setError(null)
    try {
      await login(username, password)
      const target = safeNextPath(searchParams.get('next'))
      window.location.href = target
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 429)) {
        setError(err.message)
      } else {
        setError('Terjadi kesalahan. Silakan coba lagi.')
      }
      setLoading(false)
    }
  }

  return (
    <div className={styles.page}>
      <main className={styles.card}>
        <img className={styles.logo} src="/static/brand/logo.png" alt="" />
        <h1 className={styles.title}>Paralife</h1>
        <p className={styles.subtitle}>Personal OS command center</p>
        {error && (
          <div className={styles.alert} role="alert">
            {error}
          </div>
        )}
        <form className={styles.form} onSubmit={handleSubmit}>
          <Input
            id="username"
            name="username"
            label="Username"
            autoComplete="username"
            autoFocus
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            disabled={loading}
          />
          <Input
            id="password"
            name="password"
            type="password"
            label="Password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={loading}
          />
          <Button
            type="submit"
            variant="primary"
            size="md"
            className={styles.submit}
            loading={loading}
          >
            Masuk
          </Button>
        </form>
      </main>
    </div>
  )
}
