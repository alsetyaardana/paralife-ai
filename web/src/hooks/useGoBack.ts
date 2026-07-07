import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

/**
 * Returns a callback that navigates back to wherever the user came from
 * (browser history), preserving list/filter/date state on the previous page.
 * Falls back to `fallbackPath` when there is no in-app history to return to
 * (e.g. the detail page was opened via a direct URL) — React Router sets
 * location.key to 'default' for that initial entry.
 */
export function useGoBack(fallbackPath: string): () => void {
  const navigate = useNavigate()
  const location = useLocation()

  return useCallback(() => {
    if (location.key === 'default') {
      navigate(fallbackPath)
    } else {
      navigate(-1)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key, fallbackPath])
}
