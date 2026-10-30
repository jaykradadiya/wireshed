import { MessageSquarePlusIcon, PlusIcon, PuzzleIcon, ShieldAlertIcon, UserIcon, WebhookIcon } from 'lucide-react'
import type { Endpoint, User } from '../../types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { EndpointSwitcher } from './EndpointSwitcher'
import { ScopeSwitcher } from './ScopeSwitcher'
import { useInterceptor } from '../../hooks/useInterceptor'

type Props = {
  endpoints: readonly Endpoint[]
  activeId: string | null
  activeEndpoint: Endpoint | null
  user: User | null
  canAccessAdmin: boolean
  canManageOrg: boolean
  isMutable: boolean
  publicUrl?: string | null
  onSelect: (id: string) => void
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
}

export function TopBar({
  endpoints,
  activeId,
  activeEndpoint,
  user,
  canAccessAdmin,
  canManageOrg,
  isMutable,
  publicUrl: _publicUrl = null,
  onSelect,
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
}: Props) {
  const { available: interceptorActive } = useInterceptor()

  return (
    <header className="sticky top-0 z-20 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border/50 bg-background/80 px-3.5 backdrop-blur-xl sm:px-5">
      <div className="flex shrink-0 items-center gap-2">
        <div className="relative flex size-7 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 shadow-[0_0_16px_rgba(16,185,129,0.12)] ring-1 ring-emerald-500/20 dark:text-emerald-400">
          <WebhookIcon className="size-3.5" aria-hidden="true" />
          <span className="absolute -top-0.5 -right-0.5 flex size-2" aria-hidden="true">
            <span className="absolute inline-flex size-full animate-ping motion-reduce:animate-none rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex size-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-bold tracking-tight text-foreground font-sans">WireShed</span>
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.2 font-mono text-[8px] font-semibold uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-400">
            Relay
          </span>
        </div>
      </div>
      <Separator orientation="vertical" className="h-4" />
      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
        {user ? (
          <ScopeSwitcher
            canManageOrg={canManageOrg}
            onOpenOrgSettings={onOpenOrgSettings}
            onOpenWorkspaceSettings={onOpenWorkspaceSettings}
          />
        ) : null}
        <EndpointSwitcher
          endpoints={endpoints}
          activeId={activeId}
          activeEndpoint={activeEndpoint}
          user={user}
          onSelect={onSelect}
          onQuickOpenSlug={onQuickOpenSlug}
          onRemoveShared={onRemoveShared}
        />
      </div>
      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
        {/* Nested CTA: New Endpoint */}
        <Button
          type="button"
          variant="default"
          size="xs"
          onClick={onNew}
          className="group relative h-7.5 gap-1.5 rounded-full pl-3 pr-1.5 text-xs font-medium cursor-pointer shadow-xs transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-[0.98] bg-emerald-600 hover:bg-emerald-500 text-white focus-visible:ring-1 focus-visible:ring-ring"
        >
          <span>New</span>
          <div className="flex size-4.5 items-center justify-center rounded-full bg-white/20 transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] group-hover:rotate-90">
            <PlusIcon className="size-2.5 text-white" aria-hidden="true" />
          </div>
        </Button>
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={onEdit}
          disabled={!activeId || !isMutable}
          className="h-7.5 rounded-full px-2.5 text-xs font-medium cursor-pointer transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-accent/80 active:scale-[0.98] focus-visible:ring-1 focus-visible:ring-ring hidden sm:inline-flex"
        >
          Edit
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={onDelete}
          disabled={!activeId || !isMutable}
          className="h-7.5 rounded-full px-2.5 text-xs font-medium cursor-pointer text-muted-foreground transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-destructive/10 hover:text-destructive active:scale-[0.98] focus-visible:ring-1 focus-visible:ring-destructive/30 hidden md:inline-flex"
        >
          Delete
        </Button>
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={onSettings}
          className="h-7.5 rounded-full px-2.5 text-xs font-medium cursor-pointer transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-accent/80 active:scale-[0.98] focus-visible:ring-1 focus-visible:ring-ring hidden lg:inline-flex"
        >
          Settings
        </Button>
        {onOpenInterceptor ? (
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={onOpenInterceptor}
            className="h-7.5 gap-1.5 rounded-full px-2.5 text-xs font-medium cursor-pointer transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-accent/80 active:scale-[0.98] focus-visible:ring-1 focus-visible:ring-ring"
            title="Download & configure WireShed Interceptor extension"
          >
            <PuzzleIcon className="size-3 text-sky-600 dark:text-sky-400" aria-hidden="true" />
            <span className="hidden xl:inline">Interceptor</span>
            {interceptorActive ? (
              <span className="relative flex size-1.5 items-center justify-center" aria-hidden="true">
                <span className="absolute inline-flex size-full animate-ping motion-reduce:animate-none rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex size-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
              </span>
            ) : null}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={onOpenFeedback}
          className="h-7.5 gap-1.5 rounded-full px-2.5 text-xs font-medium cursor-pointer transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-accent/80 active:scale-[0.98] focus-visible:ring-1 focus-visible:ring-ring"
          title="Submit bugs, feature requests, or feedback"
        >
          <MessageSquarePlusIcon className="size-3 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          <span className="hidden xl:inline">Feedback</span>
        </Button>

        {canAccessAdmin ? (
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={onOpenAdmin}
            className="h-7.5 gap-1.5 rounded-full border-amber-500/40 bg-amber-500/5 px-2.5 text-xs font-medium text-amber-700 hover:bg-amber-500/15 dark:text-amber-400 cursor-pointer shadow-2xs transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-[0.98] focus-visible:ring-1 focus-visible:ring-amber-500/40"
          >
            <ShieldAlertIcon className="size-3 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <span>Admin</span>
          </Button>
        ) : null}

        <Separator orientation="vertical" className="h-4 mx-0.5" />

        <Button
          type="button"
          variant={user ? 'ghost' : 'default'}
          size="xs"
          onClick={onOpenAuth}
          className="h-7.5 gap-1.5 rounded-full px-2.5 text-xs font-medium cursor-pointer transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-[0.98] focus-visible:ring-1 focus-visible:ring-ring"
        >
          <UserIcon className="size-3" aria-hidden="true" />
          {user ? (
            <span className="truncate max-w-28">{user.email}</span>
          ) : (
            'Sign In'
          )}
          {user?.role === 'super_admin' ? (
            <Badge variant="outline" className="h-4 rounded-full px-1.5 text-[9px] font-mono text-amber-700 dark:text-amber-400 border-amber-500/50 bg-amber-500/10">
              Admin
            </Badge>
          ) : null}
        </Button>
      </div>
    </header>
  )
}
