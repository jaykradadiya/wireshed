import {
  ActivityIcon,
  DatabaseIcon,
  ServerIcon,
  UsersIcon,
} from 'lucide-react'
import type { SystemMetrics } from '../../../types'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

type Props = {
  metrics: SystemMetrics | null
}

export function MetricsTab({ metrics }: Props) {
  return (
    <div className="space-y-3 pt-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="flex items-center gap-1 text-[11px]">
              <DatabaseIcon className="size-3 text-muted-foreground" /> DB Size
            </CardDescription>
            <CardTitle className="text-lg font-bold text-foreground">
              {metrics?.database_size_pretty ?? '—'}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 pt-0 text-[10px] text-muted-foreground">
            PostgreSQL 16
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="flex items-center gap-1 text-[11px]">
              <ActivityIcon className="size-3 text-muted-foreground" /> Total Events
            </CardDescription>
            <CardTitle className="text-lg font-bold text-foreground">
              {metrics?.total_events ?? '—'}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 pt-0 text-[10px] text-muted-foreground">
            Stored Webhooks
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="flex items-center gap-1 text-[11px]">
              <ServerIcon className="size-3 text-muted-foreground" /> Endpoints
            </CardDescription>
            <CardTitle className="text-lg font-bold text-foreground">
              {metrics?.total_endpoints ?? '—'}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 pt-0 text-[10px] text-muted-foreground">
            Active Slugs
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="flex items-center gap-1 text-[11px]">
              <UsersIcon className="size-3 text-muted-foreground" /> Total Users
            </CardDescription>
            <CardTitle className="text-lg font-bold text-foreground">
              {metrics?.total_users ?? '—'}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 pt-0 text-[10px] text-muted-foreground">
            Registered Accounts
          </CardContent>
        </Card>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-[11px]">Go Runtime Heap</CardDescription>
            <CardTitle className="text-base font-semibold text-foreground">
              {metrics ? `${Math.round(metrics.heap_alloc_bytes / (1024 * 1024))} MB` : '—'}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 pt-0 text-[10px] text-muted-foreground">
            RAM Budget: 512 MB
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-[11px]">Goroutines</CardDescription>
            <CardTitle className="text-base font-semibold text-foreground">
              {metrics?.num_goroutines ?? '—'}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 pt-0 text-[10px] text-muted-foreground">
            Active Concurrency
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="p-3 pb-1">
            <CardDescription className="text-[11px]">WebSocket Connections</CardDescription>
            <CardTitle className="text-base font-semibold text-foreground">
              {metrics?.active_ws_connections ?? 0}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-3 pt-0 text-[10px] text-muted-foreground">
            Live Bridge Clients
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
