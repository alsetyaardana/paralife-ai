import { useCallback, useEffect, useRef, useState } from 'react'
import { UnauthorizedError } from '../api/client'

export type ApiDataState<T> =
  | { status: 'loading' }
  | { status: 'ok'; data: T }
  | { status: 'error'; message: string }

export function useApiData<T>(
  fetcher: (signal: AbortSignal) => Promise<T>,
  deps: unknown[],
): [ApiDataState<T>, () => void] {
  const [state, setState] = useState<ApiDataState<T>>({ status: 'loading' })
  const revisionRef = useRef(0)

  const load = useCallback(() => {
    const rev = ++revisionRef.current
    const controller = new AbortController()
    setState({ status: 'loading' })
    fetcher(controller.signal)
      .then((data) => {
        if (rev === revisionRef.current) setState({ status: 'ok', data })
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        if (rev !== revisionRef.current) return
        if (err instanceof UnauthorizedError) {
          window.location.href = '/login'
          return
        }
        setState({ status: 'error', message: err?.message ?? 'Terjadi kesalahan' })
      })
    return () => controller.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  useEffect(() => {
    const cleanup = load()
    return cleanup
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load])

  return [state, load]
}
