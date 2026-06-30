import { createContext, useContext } from 'react'

export type WorkspaceModule = 'workspace' | 'ardspace'

export const ModuleContext = createContext<WorkspaceModule>('workspace')

export function useModule(): WorkspaceModule {
  return useContext(ModuleContext)
}

export function moduleLabel(module: WorkspaceModule): string {
  return module === 'ardspace' ? 'Ardspace' : 'Workspace'
}

export function moduleBasePath(module: WorkspaceModule): string {
  return module === 'ardspace' ? '/app/ardspace' : '/app/workspace'
}
