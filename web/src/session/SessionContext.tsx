import React, { createContext, useContext, useEffect, useState } from 'react'
import { fetchBootstrap, type BootstrapUser } from '../api/bootstrap'
import { setCsrfToken, UnauthorizedError } from '../api/client'

type SessionState =
  | { status: 'loading' }
  | { status: 'authenticated'; user: BootstrapUser }
  | { status: 'unauthorized' }
  | { status: 'error'; message: string }

interface SessionContextValue {
  session: SessionState
  retry: () => void
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<SessionState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setSession({ status: 'loading' })

    fetchBootstrap(controller.signal)
      .then((data) => {
        setCsrfToken(data.csrf_token)
        setSession({ status: 'authenticated', user: data.user })
      })
      .catch((err: unknown) => {
        if ((err as { name?: string }).name === 'AbortError') return
        if (err instanceof UnauthorizedError) {
          setSession({ status: 'unauthorized' })
        } else {
          setSession({
            status: 'error',
            message: err instanceof Error ? err.message : 'Terjadi kesalahan.',
          })
        }
      })

    return () => controller.abort()
  }, [attempt])

  return (
    <SessionContext.Provider value={{ session, retry: () => setAttempt((n) => n + 1) }}>
      {children}
    </SessionContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession must be used inside SessionProvider')
  return ctx
}
