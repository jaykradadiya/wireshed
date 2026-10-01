import { CorsRequirements } from '../CorsRequirements'
import { CopyButton } from '../ui/CopyButton'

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
  return (
    <div className="shrink-0 border-b border-zinc-200 bg-white px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
            Endpoint
          </div>
          <div className="mt-1 flex min-w-0 items-center gap-2">
            <code className="truncate font-mono text-sm text-emerald-700">{publicUrl}</code>
            <CopyButton value={publicUrl} />
          </div>
          <div className="mt-1 flex min-w-0 items-center gap-2 text-[11px] text-zinc-500">
            <span className="shrink-0 uppercase tracking-wide">Forward to</span>
            <code className="truncate font-mono text-xs text-zinc-800">
              {forwardTo.trim() || 'not set — open Edit'}
            </code>
          </div>
        </div>
        <div
          className={`font-mono text-xs ${
            connected ? 'text-emerald-700' : 'text-red-600'
          }`}
        >
          {connected ? '● Bridge connected' : '○ Bridge disconnected'}
        </div>
      </div>

      {!hasBridgeToken ? (
        <p className="mt-2 mb-0 text-xs text-orange-700">
          Bridge token missing — open Edit and paste the secret_key, or create a new endpoint.
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-4">
        <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-800">
          <input
            type="checkbox"
            checked={bridgeEnabled}
            onChange={(e) => onBridgeEnabledChange(e.target.checked)}
            className="accent-zinc-900"
          />
          Keep bridge socket open
        </label>
        <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-800">
          <input
            type="checkbox"
            checked={forwarding}
            onChange={(e) => onForwardingChange(e.target.checked)}
            className="accent-zinc-900"
          />
          Enable Local Forwarding
        </label>
        <button
          type="button"
          onClick={onSendTest}
          disabled={sendTestDisabled}
          className="ml-auto border border-emerald-600 bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-900 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Send Test
        </button>
      </div>

      {forwarding ? <CorsRequirements /> : null}

      {(actionMessage || actionError) && (
        <div className="mt-2">
          {actionError ? (
            <p className="m-0 text-xs text-red-600">{actionError}</p>
          ) : (
            <p className="m-0 text-xs text-emerald-700">{actionMessage}</p>
          )}
        </div>
      )}
    </div>
  )
}
