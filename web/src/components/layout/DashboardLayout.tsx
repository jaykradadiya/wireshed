import type { ReactNode } from 'react'
import type { Endpoint } from '../../types'
import { TopBar } from './TopBar'

type Props = {
  endpoints: readonly Endpoint[]
  activeId: string | null
  onSelectEndpoint: (id: string) => void
  onEdit: () => void
  onNew: () => void
  onDelete: () => void
  onSettings: () => void
  children: ReactNode
}

export function DashboardLayout({
  endpoints,
  activeId,
  onSelectEndpoint,
  onEdit,
  onNew,
  onDelete,
  onSettings,
  children,
}: Props) {
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background font-sans text-sm text-foreground">
      <TopBar
        endpoints={endpoints}
        activeId={activeId}
        onSelect={onSelectEndpoint}
        onEdit={onEdit}
        onNew={onNew}
        onDelete={onDelete}
        onSettings={onSettings}
      />
      <main className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</main>
    </div>
  )
}
