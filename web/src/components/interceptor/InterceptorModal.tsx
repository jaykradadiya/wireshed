import { useState } from 'react'
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  DownloadIcon,
  FolderArchiveIcon,
  PuzzleIcon,
  RefreshCwIcon,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { CopyButton } from '../ui/CopyButton'
import { useInterceptor } from '../../hooks/useInterceptor'
import { toast } from 'sonner'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function InterceptorModal({ open, onOpenChange }: Props) {
  const { available, check } = useInterceptor()
  const [checking, setChecking] = useState(false)

  async function handleCheck() {
    setChecking(true)
    try {
      const isConnected = await check(400)
      if (isConnected) {
        toast.success('WireShed Interceptor is connected and active!')
      } else {
        toast.info('Extension not detected yet. Ensure Developer mode is on and reload this tab.')
      }
    } finally {
      setChecking(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="flex size-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-500 ring-1 ring-sky-500/20">
              <PuzzleIcon className="size-4" />
            </div>
            <div>
              <DialogTitle className="text-base font-semibold">WireShed Interceptor</DialogTitle>
              <DialogDescription className="text-xs">
                Browser extension to bypass CORS and Private Network Access (PNA) blocks for local webhook forwarding.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 py-1 text-sm">
          {/* Status Indicator */}
          {available ? (
            <div className="flex items-start gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-emerald-800 dark:text-emerald-300">
              <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <div className="space-y-0.5 text-xs">
                <div className="flex items-center gap-2 font-medium text-emerald-950 dark:text-emerald-200">
                  <span>Extension Active & Connected</span>
                  <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/15 text-[10px] text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                    Ready
                  </Badge>
                </div>
                <p className="text-emerald-800/90 dark:text-emerald-200/80">
                  Webhooks forwarded to <code className="font-mono font-medium text-emerald-950 dark:text-emerald-100">localhost</code> and private IP networks are routed directly through the extension with zero CORS failures.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-amber-800 dark:text-amber-300">
              <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="space-y-0.5 text-xs">
                <div className="flex items-center gap-2 font-medium text-amber-950 dark:text-amber-200">
                  <span>Extension Not Detected</span>
                  <Badge variant="outline" className="border-amber-500/40 bg-amber-500/15 text-[10px] text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                    Offline
                  </Badge>
                </div>
                <p className="text-amber-800/90 dark:text-amber-200/80">
                  Follow the steps below to download and load the extension in your browser.
                </p>
              </div>
            </div>
          )}

          {/* Download Action Card */}
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 p-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-background ring-1 ring-border">
                <FolderArchiveIcon className="size-4 text-muted-foreground" />
              </div>
              <div className="truncate">
                <div className="text-xs font-medium text-foreground">wireshed-interceptor.zip</div>
                <div className="text-[11px] text-muted-foreground">Chrome / Brave / Edge (Manifest V3) · ~6 KB</div>
              </div>
            </div>
            <Button asChild size="sm" className="gap-1.5 shrink-0">
              <a href="/wireshed-interceptor.zip" download="wireshed-interceptor.zip">
                <DownloadIcon className="size-3.5" />
                <span>Download .zip</span>
              </a>
            </Button>
          </div>

          {/* Step-by-step Installation Instructions */}
          <div className="space-y-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Installation Steps
            </div>

            <ol className="space-y-2.5 text-xs text-muted-foreground">
              <li className="flex items-start gap-2.5">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 font-mono text-[11px] font-semibold text-primary ring-1 ring-primary/20">
                  1
                </span>
                <div className="pt-0.5">
                  <span className="font-medium text-foreground">Download & Extract:</span> Download{' '}
                  <code className="font-mono text-foreground">wireshed-interceptor.zip</code> above and unzip it into a folder on your computer.
                </div>
              </li>

              <li className="flex items-start gap-2.5">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 font-mono text-[11px] font-semibold text-primary ring-1 ring-primary/20">
                  2
                </span>
                <div className="space-y-1.5 pt-0.5">
                  <div>
                    <span className="font-medium text-foreground">Open Browser Extensions:</span> Open your browser extension settings and toggle{' '}
                    <strong className="text-foreground">Developer mode</strong> ON in the top-right corner.
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] text-foreground bg-muted px-1.5 py-0.5 rounded">chrome://extensions</span>
                    <CopyButton value="chrome://extensions" label="Copy URL" size="icon-xs" />
                    <span className="text-[11px] text-muted-foreground">(Paste into browser address bar)</span>
                  </div>
                </div>
              </li>

              <li className="flex items-start gap-2.5">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 font-mono text-[11px] font-semibold text-primary ring-1 ring-primary/20">
                  3
                </span>
                <div className="pt-0.5">
                  <span className="font-medium text-foreground">Load Unpacked:</span> Click the{' '}
                  <strong className="text-foreground">Load unpacked</strong> button in the top-left and choose the unzipped{' '}
                  <code className="font-mono text-foreground">wireshed-interceptor</code> directory.
                </div>
              </li>
            </ol>
          </div>

          <div className="rounded-md bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">
            <strong className="text-foreground">Source repository developer tip:</strong> You can also load unpacked directly from{' '}
            <code className="font-mono text-foreground">extension/</code> in your local WireShed clone without downloading.
          </div>
        </div>

        <DialogFooter className="flex-row items-center justify-between sm:justify-between pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCheck}
            disabled={checking}
            className="gap-1.5 text-xs"
          >
            <RefreshCwIcon className={`size-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>{checking ? 'Checking…' : 'Check Connection'}</span>
          </Button>

          <Button type="button" variant="default" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
