import React, { createContext, useContext, useEffect, useState } from 'react'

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

  const setShellTitle = (t: string, s?: string) => {
    setTitle(t)
    setSubtitle(s)
  }

  return (
    <ShellTitleContext.Provider value={{ title, subtitle, setShellTitle }}>
      {children}
    </ShellTitleContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useShellTitle() {
  return useContext(ShellTitleContext)
}

export function PageTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  const { setShellTitle } = useShellTitle()
  useEffect(() => {
    setShellTitle(title, subtitle)
    document.title = `${title} — Paralife`
    return () => {
      setShellTitle('Paralife')
      document.title = 'Paralife'
    }
  }, [title, subtitle, setShellTitle])
  return null
}
