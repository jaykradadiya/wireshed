import { ShieldAlertIcon, UserIcon } from 'lucide-react'
import type { Endpoint, User } from '../../types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { EndpointSwitcher } from './EndpointSwitcher'

type Props = {
  endpoints: readonly Endpoint[]
  activeId: string | null
  activeEndpoint: Endpoint | null
  user: User | null
  canAccessAdmin: boolean
  isMutable: boolean
  onSelect: (id: string) => void
  onEdit: () => void
  onNew: () => void
  onDelete: () => void
  onQuickOpenSlug: (slug: string) => Promise<boolean>
  onRemoveShared?: (id: string) => void
  onSettings: () => void
  onOpenAuth: () => void
  onOpenAdmin: () => void
}

export function TopBar({
  endpoints,
  activeId,
  activeEndpoint,
  user,
  canAccessAdmin,
  isMutable,
  onSelect,
  onEdit,
  onNew,
  onDelete,
  onQuickOpenSlug,
  onRemoveShared,
  onSettings,
  onOpenAuth,
  onOpenAdmin,
}: Props) {
  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-border bg-card px-4">
      <div className="shrink-0 text-sm font-semibold tracking-tight text-foreground">WireShed</div>
      <Separator orientation="vertical" className="h-5" />
      <div className="flex min-w-0 flex-1 items-center gap-2">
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
