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
          <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Endpoint
          </div>
          <div className="mt-1 flex min-w-0 items-center gap-2">
            <code className="truncate font-mono text-sm text-emerald-700">{publicUrl}</code>
            <CopyButton value={publicUrl} />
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
          size="sm"
          className="ml-auto bg-emerald-600 text-white hover:bg-emerald-700"
          onClick={onSendTest}
          disabled={sendTestDisabled}
        >
          Send Test
        </Button>
      </div>

      {forwarding ? <CorsRequirements /> : null}

      {actionError ? (
        <Alert variant="destructive" className="mt-2">
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      ) : null}
      {!actionError && actionMessage ? (
        <Alert className="mt-2">
          <AlertDescription>{actionMessage}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  )
}
