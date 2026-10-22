import { MessageSquarePlusIcon, PuzzleIcon, ShieldAlertIcon, UserIcon } from 'lucide-react'
import type { Endpoint, User } from '../../types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { CopyButton } from '../ui/CopyButton'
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
  publicUrl = null,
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
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border bg-card px-4">
      <div className="shrink-0 text-sm font-semibold tracking-tight text-foreground">WireShed</div>
      <Separator orientation="vertical" className="h-5" />
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {user ? (
          <ScopeSwitcher
            canManageOrg={canManageOrg}
            onOpenOrgSettings={onOpenOrgSettings}
            onOpenWorkspaceSettings={onOpenWorkspaceSettings}
          />
        ) : null}
        <span className="shrink-0 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          Switch
        </span>
        <EndpointSwitcher
          endpoints={endpoints}
          activeId={activeId}
          activeEndpoint={activeEndpoint}
          user={user}
          onSelect={onSelect}
          onQuickOpenSlug={onQuickOpenSlug}
          onRemoveShared={onRemoveShared}
        />
        {activeEndpoint && publicUrl ? (
          <CopyButton
            value={publicUrl}
            label="Copy URL"
            title={publicUrl}
            size="sm"
            className="shrink-0"
          />
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <Button type="button" variant="outline" size="sm" onClick={onEdit} disabled={!activeId || !isMutable}>
          Edit
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={onNew}>
          New
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          onClick={onDelete}
          disabled={!activeId || !isMutable}
        >
          Delete
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={onSettings}>
          Settings
        </Button>
        {onOpenInterceptor ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenInterceptor}
            className="gap-1.5 text-xs"
            title="Download & configure WireShed Interceptor extension"
          >
            <PuzzleIcon className="size-3.5 text-sky-500" />
            <span>Interceptor</span>
            {interceptorActive ? (
              <span className="size-1.5 rounded-full bg-emerald-500 ring-2 ring-emerald-500/20" title="Connected" />
            ) : null}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onOpenFeedback}
          className="gap-1.5 text-xs"
          title="Submit bugs, feature requests, or feedback"
        >
          <MessageSquarePlusIcon className="size-3.5 text-indigo-500" />
          <span>Feedback</span>
        </Button>

        {canAccessAdmin ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenAdmin}
            className="gap-1.5 border-amber-500/40 text-amber-600 hover:bg-amber-500/10 dark:text-amber-400"
          >
            <ShieldAlertIcon className="size-3.5" />
            Admin
          </Button>
        ) : null}

        <Separator orientation="vertical" className="h-5 mx-0.5" />

        <Button
          type="button"
          variant={user ? 'ghost' : 'default'}
          size="sm"
          onClick={onOpenAuth}
          className="gap-1.5 text-xs"
        >
          <UserIcon className="size-3.5" />
          {user ? (
            <span className="truncate max-w-[120px]">{user.email}</span>
          ) : (
            'Sign In'
          )}
          {user?.role === 'super_admin' ? (
            <Badge variant="outline" className="h-4 px-1 text-[9px] text-amber-500 border-amber-500/50">
              Admin
            </Badge>
          ) : null}
        </Button>
      </div>
    </header>
  )
}
