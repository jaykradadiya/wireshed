import { useEffect, useState } from 'react'
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { CheckCircle2Icon, TriangleAlertIcon, XIcon } from 'lucide-react'
import { useInterceptor } from '../hooks/useInterceptor'

const DISMISS_KEY = 'wireshed_cors_tip_dismissed'

type Props = {
  storageKey?: string
}

export function CorsRequirements({ storageKey = DISMISS_KEY }: Props) {
  const [dismissed, setDismissed] = useState(false)
  const { available: interceptorActive } = useInterceptor()

  useEffect(() => {
    setDismissed(localStorage.getItem(storageKey) === '1')
  }, [storageKey])

  function dismiss() {
    localStorage.setItem(storageKey, '1')
    setDismissed(true)
  }

  function showAgain() {
    localStorage.removeItem(storageKey)
    setDismissed(false)
  }

  if (interceptorActive) {
    return (
      <Alert className="mt-2 border-emerald-500/30 bg-emerald-500/10 text-emerald-300">
        <CheckCircle2Icon className="text-emerald-400" />
        <AlertTitle className="text-emerald-300">WireShed Interceptor active</AlertTitle>
        <AlertDescription className="text-emerald-200/80">
          Browser CORS and Private Network Access limitations are bypassed via extension host permissions.
        </AlertDescription>
      </Alert>
    )
  }

  if (dismissed) {
    return (
      <div className="mt-2">
        <Button type="button" variant="ghost" size="xs" onClick={showAgain}>
          Show local forwarding tip
        </Button>
      </div>
    )
  }

  return (
    <Alert className="mt-2 pr-10">
      <TriangleAlertIcon />
      <AlertTitle>Local forwarding tip</AlertTitle>
      <AlertDescription>
        Browser bridge calls <span className="font-mono">forward_to</span> with{' '}
        <span className="font-mono">fetch()</span>. Your local API must allow CORS, or install the{' '}
        <span className="font-semibold text-foreground">WireShed Interceptor</span> extension to bypass CORS automatically.
      </AlertDescription>
      <AlertAction>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label="Dismiss tip"
          onClick={dismiss}
        >
          <XIcon />
        </Button>
      </AlertAction>
    </Alert>
  )
}
