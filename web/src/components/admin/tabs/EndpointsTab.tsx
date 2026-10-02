import type { Endpoint, User } from '../../../types'
import { Badge } from '@/components/ui/badge'

type Props = {
  endpoints: Endpoint[]
  usersByID: Map<string, User>
}

export function EndpointsTab({ endpoints, usersByID }: Props) {
  return (
    <div className="pt-2">
      <div className="rounded-lg border border-border">
        <div className="border-b border-border bg-muted/40 px-3 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          All Platform Endpoints ({endpoints.length})
        </div>
        <div className="max-h-72 divide-y divide-border overflow-y-auto">
          {endpoints.length === 0 ? (
            <div className="p-4 text-center text-xs text-muted-foreground">No endpoints found.</div>
          ) : (
            endpoints.map((ep) => (
              <div key={ep.id} className="flex items-center justify-between p-3 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-foreground">{ep.name}</div>
                  <div className="font-mono text-[11px] text-muted-foreground">/h/{ep.slug}</div>
                  <div className="mt-1 space-y-0.5 text-[11px] text-muted-foreground">
                    <div>
                      Created by:{' '}
                      <span className="font-medium text-foreground">
                        {ep.user_id
                          ? usersByID.get(ep.user_id)?.email ?? `Unknown user (${ep.user_id})`
                          : 'Anonymous'}
                      </span>
                    </div>
                    <div className="break-all font-mono">Device ID: {ep.device_id || 'Not available'}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={ep.visibility === 'private' ? 'destructive' : 'outline'}>
                    {ep.visibility ?? 'public'}
                  </Badge>
                  <Badge variant="secondary" className="font-mono text-[10px]">
                    {ep.user_id ? 'User' : 'Anonymous'}
                  </Badge>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
