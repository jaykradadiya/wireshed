import { useEffect, useState } from 'react'
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { CheckCircle2Icon, DownloadIcon, TriangleAlertIcon, XIcon } from 'lucide-react'
import { useInterceptor } from '../hooks/useInterceptor'
import { InterceptorModal } from './interceptor/InterceptorModal'

const DISMISS_KEY = 'wireshed_cors_tip_dismissed'

type Props = {
  storageKey?: string
  onOpenInstall?: () => void
}

export function CorsRequirements({ storageKey = DISMISS_KEY, onOpenInstall }: Props) {
  const [dismissed, setDismissed] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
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

  function handleOpenInstall() {
    if (onOpenInstall) {
      onOpenInstall()
    } else {
      setModalOpen(true)
    }
  }

  if (interceptorActive) {
    return (
      <>
        <Alert className="mt-2 border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300">
          <CheckCircle2Icon className="text-emerald-600 dark:text-emerald-400" />
          <div className="flex flex-1 items-center justify-between gap-2">
            <div>
              <AlertTitle className="text-emerald-950 dark:text-emerald-200 font-medium">WireShed Interceptor active</AlertTitle>
              <AlertDescription className="text-emerald-800/90 dark:text-emerald-200/80">
                Browser CORS and Private Network Access limitations are bypassed via extension host permissions.
              </AlertDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="shrink-0 text-emerald-800 hover:bg-emerald-500/20 hover:text-emerald-950 dark:text-emerald-300 dark:hover:bg-emerald-500/20 dark:hover:text-emerald-200"
              onClick={handleOpenInstall}
            >
              Manage
            </Button>
          </div>
        </Alert>
        <InterceptorModal open={modalOpen} onOpenChange={setModalOpen} />
      </>
    )
  }

  if (dismissed) {
    return (
      <div className="mt-2 flex items-center gap-2">
        <Button type="button" variant="ghost" size="xs" onClick={showAgain}>
          Show local forwarding tip
        </Button>
        <Button
          type="button"
          variant="outline"
          size="xs"
          className="gap-1.5"
          onClick={handleOpenInstall}
        >
          <DownloadIcon className="size-3" />
          <span>Install Extension</span>
        </Button>
        <InterceptorModal open={modalOpen} onOpenChange={setModalOpen} />
      </div>
    )
  }

  return (
    <>
      <Alert className="mt-2 pr-10">
        <TriangleAlertIcon />
        <AlertTitle>Local forwarding tip</AlertTitle>
        <AlertDescription className="space-y-2">
          <p>
            Browser bridge calls <span className="font-mono">forward_to</span> with{' '}
            <span className="font-mono">fetch()</span>. Your local API must allow CORS, or install the{' '}
            <span className="font-semibold text-foreground">WireShed Interceptor</span> extension to bypass CORS automatically.
          </p>
          <div className="flex items-center gap-2 pt-0.5">
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="gap-1.5"
              onClick={handleOpenInstall}
            >
              <DownloadIcon className="size-3" />
              <span>Download & Install Extension</span>
            </Button>
          </div>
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
      <InterceptorModal open={modalOpen} onOpenChange={setModalOpen} />
    </>
  )
}
