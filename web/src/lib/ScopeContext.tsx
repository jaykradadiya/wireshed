import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { loadScope, saveScope, type ScopeIds } from './scope'

type ScopeContextValue = ScopeIds & {
  setOrganizationId: (id: string | null) => void
  setWorkspaceId: (id: string | null) => void
  clear: () => void
}

const ScopeContext = createContext<ScopeContextValue | null>(null)

export function ScopeProvider({ children }: { children: ReactNode }) {
  const [organizationId, setOrganizationIdState] = useState<string | null>(() => loadScope().organizationId)
  const [workspaceId, setWorkspaceIdState] = useState<string | null>(() => loadScope().workspaceId)

  useEffect(() => {
    saveScope({ organizationId, workspaceId })
  }, [organizationId, workspaceId])

  function setOrganizationId(id: string | null) {
    setOrganizationIdState(id)
    setWorkspaceIdState(null)
  }

  function setWorkspaceId(id: string | null) {
    setWorkspaceIdState(id)
  }

  function clear() {
    setOrganizationIdState(null)
    setWorkspaceIdState(null)
  }

  return (
    <ScopeContext.Provider
      value={{
        organizationId,
        workspaceId,
        setOrganizationId,
        setWorkspaceId,
        clear,
      }}
    >
      {children}
    </ScopeContext.Provider>
  )
}

export function useScope(): ScopeContextValue {
  const ctx = useContext(ScopeContext)
  if (!ctx) {
    throw new Error('useScope must be used within ScopeProvider')
  }
  return ctx
}
