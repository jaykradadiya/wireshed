import { UsersIcon } from 'lucide-react'
import { useWorkspaceMembers } from '../../hooks/useWorkspaceMembers'
import { Badge } from '@/components/ui/badge'

type Props = {
  workspaceId: string
}

export function WorkspaceTeamMembers({ workspaceId }: Props) {
  const { members, isLoading, error } = useWorkspaceMembers(workspaceId)

  return (
    <div className="mt-3 space-y-2 border-t border-border/40 pt-3">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        <UsersIcon className="size-3" />
        Team members
        {!isLoading ? (
          <span className="font-normal normal-case text-muted-foreground">({members.length})</span>
        ) : null}
      </div>

      {isLoading ? (
        <p className="text-[11px] text-muted-foreground">Loading members…</p>
      ) : error ? (
        <p className="text-[11px] text-destructive">Failed to load members</p>
      ) : members.length === 0 ? (
        <p className="text-[11px] text-muted-foreground">No members assigned to this workspace.</p>
      ) : (
        <ul className="space-y-1.5">
          {members.map((m) => (
            <li key={m.user_id} className="flex items-center justify-between gap-2 text-[11px]">
              <span className="min-w-0 truncate font-medium text-foreground">{m.email}</span>
              <Badge variant="outline" className="h-5 shrink-0 px-1.5 text-[10px] capitalize">
                {m.role}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
