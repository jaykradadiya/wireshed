import { GlobeIcon, LockIcon, SendIcon } from 'lucide-react'
import type { EndpointStats } from '../../types'
import { CorsRequirements } from '../CorsRequirements'
import { CopyButton } from '../ui/CopyButton'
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
    <div className="shrink-0 border-b border-border/50 bg-background/50 px-3 py-2 backdrop-blur-md">
      {/* Compact Double-Bezel Command Strip */}
      <div className="rounded-xl border border-border/70 bg-card/60 p-1 shadow-2xs transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] hover:border-border">
        <div className="rounded-[calc(0.75rem-1px)] border border-border/40 bg-card px-3 py-2 space-y-2 shadow-[inset_0_1px_1px_rgba(255,255,255,0.06)]">
          {/* Row 1: Target Ingress, Routing, Bridge Status & Telemetry */}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
            {/* Left: Endpoint URL Chip + Routing */}
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <Badge
                variant="outline"
                className={
                  visibility === 'private'
                    ? 'h-5 gap-1 rounded-full border-rose-500/30 bg-rose-500/10 px-2 font-mono text-[9px] uppercase tracking-wider text-rose-700 dark:text-rose-400'
                    : isMutable
                      ? 'h-5 gap-1 rounded-full border-emerald-500/30 bg-emerald-500/10 px-2 font-mono text-[9px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400'
                      : 'h-5 gap-1 rounded-full border-sky-500/30 bg-sky-500/10 px-2 font-mono text-[9px] uppercase tracking-wider text-sky-700 dark:text-sky-400'
                }
              >
                {visibility === 'private' ? (
                  <>
                    <LockIcon className="size-2.5" aria-hidden="true" />
                    <span>Private</span>
                  </>
                ) : (
                  <>
                    <GlobeIcon className="size-2.5" aria-hidden="true" />
                    <span>Public</span>
                  </>
                )}
              </Badge>

              <div className="flex min-w-0 max-w-full items-center gap-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-2 py-0.5 shadow-2xs">
                <code className="truncate font-mono text-xs font-semibold tracking-tight text-emerald-700 dark:text-emerald-400 selection:bg-emerald-500/20">
                  {publicUrl}
                </code>
                <CopyButton
                  value={publicUrl}
                  size="icon-xs"
                  title="Copy webhook URL"
                  className="size-5 shrink-0 rounded-md border-0 bg-transparent text-emerald-700 hover:bg-emerald-500/15 hover:text-emerald-900 dark:text-emerald-400 dark:hover:bg-emerald-500/20 dark:hover:text-emerald-200"
                />
              </div>

              <div className="hidden md:flex items-center gap-1.5 text-xs text-muted-foreground min-w-0">
                <span className="text-muted-foreground/40 font-mono">→</span>
                <span className="font-mono text-[10px] uppercase text-muted-foreground/70 shrink-0">Forward to</span>
                <code className="truncate rounded border border-border/50 bg-muted/40 px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                  {forwardTo.trim() || 'not configured — click Edit above'}
                </code>
              </div>
            </div>

            {/* Right: Bridge Status & Telemetry Counters */}
            <div className="flex shrink-0 items-center gap-2">
              {/* Bridge Connection status pill */}
              {hasForwardTo ? (
                connected ? (
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
                    <span className="relative flex size-1.5 shrink-0 items-center justify-center" aria-hidden="true">
                      <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex size-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
                    </span>
                    <span>Online</span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-rose-700 dark:text-rose-400">
                    <span className="size-1.5 rounded-full bg-rose-600 dark:bg-rose-400 shrink-0" />
                    <span>Offline</span>
                  </div>
                )
              ) : (
                <div className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-border/80 bg-muted/40 px-2 py-0.5 font-mono text-[10px] font-medium text-muted-foreground">
                  <span className="size-1.5 rounded-full bg-muted-foreground/50 shrink-0" />
                  <span>Idle</span>
                </div>
              )}

              {/* Stats badges cluster */}
              {stats ? (
                <div className="flex items-center gap-1 font-mono text-[10px] tabular-nums">
                  <div className="flex items-center gap-1 rounded-md border border-border/60 bg-muted/30 px-1.5 py-0.5 text-muted-foreground">
                    <span className="opacity-70">Events</span>
                    <strong className="font-semibold text-foreground">{stats.total_events}</strong>
                  </div>
                  <div className="flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-emerald-700 dark:text-emerald-400">
                    <span className="opacity-70">OK</span>
                    <strong className="font-semibold">{stats.forwarded}</strong>
                  </div>
                  {stats.failed > 0 ? (
                    <div className="flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 text-rose-700 dark:text-rose-400">
                      <span className="opacity-70">Fail</span>
                      <strong className="font-semibold">{stats.failed}</strong>
                    </div>
                  ) : null}
                  {stats.retriggered > 0 ? (
                    <div className="flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-amber-700 dark:text-amber-400">
                      <span className="opacity-70">Retry</span>
                      <strong className="font-semibold">{stats.retriggered}</strong>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>

          {/* Row 2: Switches, Extension Helper & Send Test Action */}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-border/30 pt-1.5">
            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <div className="flex items-center gap-1.5">
                <Switch
                  id="bridge-enabled"
                  size="sm"
                  checked={bridgeEnabled}
                  onCheckedChange={onBridgeEnabledChange}
                  className="cursor-pointer scale-85 origin-left"
                />
                <Label htmlFor="bridge-enabled" className="text-xs font-normal cursor-pointer select-none text-muted-foreground hover:text-foreground">
                  Keep bridge open
                </Label>
              </div>

              <div className="flex items-center gap-1.5">
                <Switch
                  id="forwarding-enabled"
                  size="sm"
                  checked={forwarding}
                  onCheckedChange={onForwardingChange}
                  className="cursor-pointer scale-85 origin-left"
                />
                <Label htmlFor="forwarding-enabled" className="text-xs font-normal cursor-pointer select-none text-muted-foreground hover:text-foreground">
                  Local Forwarding
                </Label>
              </div>

              {forwarding ? (
                <CorsRequirements compact />
              ) : null}
            </div>

            {/* Compact Send Test CTA */}
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={sendTestDisabled}
              onClick={onSendTest}
              className="group h-6.5 gap-1.5 rounded-full pl-2.5 pr-1.5 text-xs font-medium cursor-pointer shadow-2xs transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-accent/80 active:scale-[0.98]"
            >
              <span>Send test</span>
              <div className="flex size-4 items-center justify-center rounded-full bg-muted transition-transform duration-200 group-hover:translate-x-0.5">
                <SendIcon className="size-2 text-foreground/80" aria-hidden="true" />
              </div>
            </Button>
          </div>

          {/* Feedback & Alert Messages */}
          {actionMessage ? (
            <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400" role="status">
              {actionMessage}
            </p>
          ) : null}
          {actionError ? (
            <p className="text-[11px] font-medium text-destructive" role="alert">
              {actionError}
            </p>
          ) : null}
          {!hasBridgeToken ? (
            <Alert variant="destructive" className="py-1 px-2 text-xs">
              <AlertDescription className="text-xs">
                Bridge secret missing — open Edit and paste the secret from create.
              </AlertDescription>
            </Alert>
          ) : null}
        </div>
      </div>
    </div>
  )
}
