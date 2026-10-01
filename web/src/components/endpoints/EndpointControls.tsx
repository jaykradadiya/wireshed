import { Share2Icon } from 'lucide-react'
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
  secretKey,
  slug,
  sendTestDisabled,
  onBridgeEnabledChange,
  onForwardingChange,
  onSendTest,
  actionMessage,
  actionError,
}: Props) {
  const hasForwardTo = Boolean(forwardTo.trim())
  const shareUrl =
    typeof window !== 'undefined' && slug
      ? secretKey
        ? `${window.location.origin}/#/e/${slug}#token=${secretKey}`
        : `${window.location.origin}/#/e/${slug}`
      : ''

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
            <CopyButton value={publicUrl} />
            {shareUrl ? (
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => navigator.clipboard.writeText(shareUrl)}
                  className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                  title="Copy cross-device share link"
                >
                  <Share2Icon className="size-3" />
                  Share Link
                </Button>
              </div>
            ) : null}
          </div>
          <div className="mt-1 flex min-w-0 items-center gap-2 text-[11px] text-muted-foreground">
            <span className="shrink-0 uppercase tracking-wide">Forward to</span>
            <code className="truncate font-mono text-xs text-foreground">
              {forwardTo.trim() || 'not set — open Edit'}
            </code>
          </div>
        </div>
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
      </div>

      {!hasBridgeToken ? (
        <Alert variant="destructive" className="mt-2">
          <AlertDescription>
            Bridge token missing — open Edit and paste the secret_key, or create a new endpoint.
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
