import type { ReactNode } from 'react'
import type { Endpoint, User } from '../../types'
import { isImpersonating, exitImpersonation } from '../../lib/auth'
import { TopBar } from './TopBar'

type Props = {
  endpoints: readonly Endpoint[]
  activeId: string | null
  activeEndpoint: Endpoint | null
  user: User | null
  canAccessAdmin: boolean
  canManageOrg: boolean
  isMutable: boolean
  publicUrl?: string | null
  onSelectEndpoint: (id: string) => void
  onEdit: () => void
  onNew: () => void
  onDelete: () => void
  onQuickOpenSlug: (slug: string) => Promise<boolean>
  onRemoveShared?: (id: string) => void
  onSettings: () => void
  onOpenFeedback: () => void
  onOpenInterceptor?: () => void
  onOpenAuth: () => void
  onOpenAdmin: () => void
  onOpenOrgSettings: () => void
  onOpenWorkspaceSettings: () => void
  children: ReactNode
}

export function DashboardLayout({
  endpoints,
  activeId,
  activeEndpoint,
  user,
  canAccessAdmin,
  canManageOrg,
  isMutable,
  publicUrl = null,
  onSelectEndpoint,
  onEdit,
  onNew,
  onDelete,
  onQuickOpenSlug,
  onRemoveShared,
  onSettings,
  onOpenFeedback,
  onOpenInterceptor,
  onOpenAuth,
  onOpenAdmin,
  onOpenOrgSettings,
  onOpenWorkspaceSettings,
  children,
}: Props) {
  const impersonating = isImpersonating()

  return (
    <div className="relative flex h-screen flex-col overflow-hidden bg-background font-sans text-sm text-foreground selection:bg-emerald-500/20">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-1.5 focus:text-xs focus:font-medium focus:text-primary-foreground focus:shadow-md focus:outline-none"
      >
        Skip to content
      </a>
      {/* Ambient Ethereal Glow Mesh (Vanguard Archetype) */}
      <div
        className="pointer-events-none fixed -top-48 left-1/2 -translate-x-1/2 h-[480px] w-[1000px] rounded-full bg-gradient-to-b from-emerald-500/8 via-sky-500/4 to-transparent blur-[140px]"
        aria-hidden="true"
      />
      {impersonating ? (
        <div className="z-30 flex items-center justify-between border-b border-amber-500/40 bg-amber-500/15 px-4 py-1.5 font-mono text-xs text-amber-600 dark:text-amber-400 backdrop-blur-md">
          <span>Viewing as impersonated user ({user?.email ?? 'active user'})</span>
          <button
            type="button"
            onClick={() => {
              exitImpersonation()
              window.location.reload()
            }}
            className="font-medium underline hover:text-amber-500 cursor-pointer rounded px-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-500"
          >
            Exit Impersonation
          </button>
        </div>
      ) : null}
      <TopBar
        endpoints={endpoints}
        activeId={activeId}
        activeEndpoint={activeEndpoint}
        user={user}
        canAccessAdmin={canAccessAdmin}
        canManageOrg={canManageOrg}
        isMutable={isMutable}
        publicUrl={publicUrl}
        onSelect={onSelectEndpoint}
        onEdit={onEdit}
        onNew={onNew}
        onDelete={onDelete}
        onQuickOpenSlug={onQuickOpenSlug}
        onRemoveShared={onRemoveShared}
        onSettings={onSettings}
        onOpenFeedback={onOpenFeedback}
        onOpenInterceptor={onOpenInterceptor}
        onOpenAuth={onOpenAuth}
        onOpenAdmin={onOpenAdmin}
        onOpenOrgSettings={onOpenOrgSettings}
        onOpenWorkspaceSettings={onOpenWorkspaceSettings}
      />
      <main id="main-content" className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden">{children}</main>
    </div>
  )
}
