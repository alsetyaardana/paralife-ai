import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'

interface ShellTitleValue {
  title: string
  subtitle?: string
  setShellTitle: (title: string, subtitle?: string) => void
}

const ShellTitleContext = createContext<ShellTitleValue>({
  title: 'Paralife',
  subtitle: undefined,
  setShellTitle: () => {},
})

export function ShellTitleProvider({ children }: { children: React.ReactNode }) {
  const [title, setTitle] = useState('Paralife')
  const [subtitle, setSubtitle] = useState<string | undefined>(undefined)

  const setShellTitle = useCallback((t: string, s?: string) => {
    setTitle(t)
    setSubtitle(s)
  }, [])

  return (
    <ShellTitleContext.Provider value={{ title, subtitle, setShellTitle }}>
      {children}
    </ShellTitleContext.Provider>
  )
}

export function useShellTitle() {
  return useContext(ShellTitleContext)
}

export function usePageTitle(title: string, subtitle?: string, documentTitle?: string) {
  const { setShellTitle } = useShellTitle()
  useEffect(() => {
    setShellTitle(title, subtitle)
    document.title = `${documentTitle ?? title} — Paralife`
    return () => {
      setShellTitle('Paralife')
      document.title = 'Paralife'
    }
  }, [title, subtitle, documentTitle, setShellTitle])
}

export function PageTitle({ title, subtitle, documentTitle }: { title: string; subtitle?: string; documentTitle?: string }) {
  usePageTitle(title, subtitle, documentTitle)
  return null
}
