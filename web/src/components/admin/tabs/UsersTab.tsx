import { EyeIcon } from 'lucide-react'
import type { User } from '../../../types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

type Props = {
  users: User[]
  onImpersonate: (userId: string) => void
}

export function UsersTab({ users, onImpersonate }: Props) {
  return (
    <div className="pt-2">
      <div className="rounded-lg border border-border">
        <div className="border-b border-border bg-muted/40 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Registered Users ({users.length})
        </div>
        <div className="divide-y divide-border">
          {users.length === 0 ? (
            <div className="p-4 text-center text-xs text-muted-foreground">No registered users yet.</div>
          ) : (
            users.map((u) => (
              <div key={u.id} className="flex items-center justify-between p-3 text-xs">
                <div>
                  <div className="font-medium text-foreground">{u.email}</div>
                  <div className="text-[11px] text-muted-foreground">
                    ID: <span className="font-mono">{u.id}</span> · Joined{' '}
                    {new Date(u.created_at).toLocaleDateString()}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={u.role === 'super_admin' ? 'default' : 'secondary'} className="capitalize">
                    {u.role === 'super_admin' ? 'Super Admin' : u.role}
                  </Badge>
                  {u.role !== 'super_admin' ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onImpersonate(u.id)}
                      className="h-7 gap-1 px-2 text-xs"
                    >
                      <EyeIcon className="size-3" /> Impersonate
                    </Button>
                  ) : (
                    <span className="px-1 text-[11px] italic text-muted-foreground">Primary Admin</span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
