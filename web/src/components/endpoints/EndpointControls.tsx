import type { EndpointStats } from '../../types'
import { CorsRequirements } from '../CorsRequirements'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'

type Props = {
  publicUrl: string
  forwardTo: string
  connected: boolean
  bridgeEnabled: boolean
  forwarding: boolean
  hasBridgeToken: boolean
  isMutable?: boolean
  visibility?: 'public' | 'private'
  secretKey?: string
  slug?: string
  stats?: EndpointStats
  sendTestDisabled?: boolean
  onBridgeEnabledChange: (value: boolean) => void
  onForwardingChange: (value: boolean) => void
  onSendTest: () => void
  actionMessage: string | null
  actionError: string | null
}

export function EndpointControls({
  publicUrl,
  forwardTo,
  connected,
  bridgeEnabled,
  forwarding,
  hasBridgeToken,
  isMutable = true,
  visibility = 'public',
  secretKey: _secretKey,
  slug: _slug,
  stats,
  sendTestDisabled,
  onBridgeEnabledChange,
  onForwardingChange,
  onSendTest,
  actionMessage,
  actionError,
}: Props) {
  const hasForwardTo = Boolean(forwardTo.trim())

  return (
    <div className="shrink-0 border-b border-border bg-card px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Endpoint
            </span>
            <Badge
              variant={visibility === 'private' ? 'destructive' : 'outline'}
              className="text-[10px] uppercase h-4 px-1 font-mono"
            >
              {visibility === 'private'
                ? '🔒 Private'
                : isMutable
                  ? '🌐 Public'
                  : '🌐 Public (View Only)'}
            </Badge>
          </div>
          <div className="mt-1 flex min-w-0 items-center gap-2">
            <code className="truncate font-mono text-sm text-emerald-700">{publicUrl}</code>
          </div>
          <div className="mt-1 flex min-w-0 items-center gap-2 text-[11px] text-muted-foreground">
            <span className="shrink-0 uppercase tracking-wide">Forward to</span>
            <code className="truncate font-mono text-xs text-foreground">
              {forwardTo.trim() || 'not set — open Edit'}
            </code>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          {hasForwardTo ? (
            connected ? (
              <Badge className="border-transparent bg-emerald-600 font-mono text-white">
                Bridge connected
              </Badge>
            ) : (
              <Badge variant="destructive" className="font-mono">
                Bridge disconnected
              </Badge>
            )
          ) : null}

          {stats ? (
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
              <span className="rounded bg-muted/60 px-1.5 py-0.5 text-muted-foreground">
                Events: <strong className="text-foreground">{stats.total_events}</strong>
              </span>
              <span className="rounded bg-muted/60 px-1.5 py-0.5 text-muted-foreground">
                Attempts: <strong className="text-foreground">{stats.total_attempts}</strong>
              </span>
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-600 dark:text-emerald-400">
                Forwarded: <strong>{stats.forwarded}</strong>
              </span>
              {stats.failed > 0 ? (
                <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-rose-600 dark:text-rose-400">
                  Failed: <strong>{stats.failed}</strong>
                </span>
              ) : null}
              {stats.retriggered > 0 ? (
                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-600 dark:text-amber-400">
                  Retriggers: <strong>{stats.retriggered}</strong>
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {!hasBridgeToken ? (
        <Alert variant="destructive" className="mt-2">
          <AlertDescription>
            Bridge secret missing — open Edit and paste the secret from create, or create a new endpoint.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <Switch
            id="bridge-enabled"
            size="sm"
            checked={bridgeEnabled}
            onCheckedChange={onBridgeEnabledChange}
          />
          <Label htmlFor="bridge-enabled" className="text-xs font-normal">
            Keep bridge socket open
          </Label>
        </div>
        <div className="flex items-center gap-2">
          <Switch
            id="forwarding-enabled"
            size="sm"
            checked={forwarding}
            onCheckedChange={onForwardingChange}
          />
          <Label htmlFor="forwarding-enabled" className="text-xs font-normal">
            Enable Local Forwarding
          </Label>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={sendTestDisabled}
          onClick={onSendTest}
        >
          Send test event
        </Button>
      </div>

      {forwarding ? (
        <div className="mt-3">
          <CorsRequirements />
        </div>
      ) : null}

      {actionMessage ? (
        <p className="mt-2 text-xs text-muted-foreground">{actionMessage}</p>
      ) : null}
      {actionError ? <p className="mt-2 text-xs text-destructive">{actionError}</p> : null}
    </div>
  )
}
