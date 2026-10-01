import { useEffect, useState } from 'react'
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { TriangleAlertIcon, XIcon } from 'lucide-react'

const DISMISS_KEY = 'wireshed_cors_tip_dismissed'

type Props = {
  storageKey?: string
}

export function CorsRequirements({ storageKey = DISMISS_KEY }: Props) {
  const [dismissed, setDismissed] = useState(false)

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
        <span className="font-mono">fetch()</span>. Your local API must allow origin{' '}
        <span className="font-mono">http://localhost:5173</span> (CORS). Prefer{' '}
        <span className="font-mono">http://127.0.0.1:3000/…</span> for your app — not another
        WireShed URL unless you need chaining.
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
