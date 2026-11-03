import { useState } from 'react'
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  DownloadIcon,
  ExternalLinkIcon,
  FolderArchiveIcon,
  RefreshCwIcon,
  WebhookIcon,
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
import { Kbd } from '@/components/ui/kbd'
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
      <DialogContent className="sm:max-w-xl p-6">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/20 shrink-0">
              <WebhookIcon className="size-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 ring-1 ring-emerald-500/20">
                  Network Bridge & CORS Bypass
                </span>
              </div>
              <DialogTitle className="text-xl">WireShed Interceptor</DialogTitle>
            </div>
          </div>
          <DialogDescription className="pt-1 text-xs leading-relaxed">
            Lightweight client-side browser companion that eliminates CORS boundaries and Chromium Private Network Access (PNA) restrictions when forwarding live webhooks to local servers.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1 text-sm">
          {/* Status Indicator */}
          {available ? (
            <div className="flex items-start gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-emerald-800 dark:text-emerald-300 shadow-xs">
              <div className="relative mt-0.5 shrink-0 flex items-center justify-center">
                <span className="absolute inline-flex size-3 animate-ping motion-reduce:animate-none rounded-full bg-emerald-400 opacity-75" />
                <CheckCircle2Icon className="relative size-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              </div>
              <div className="space-y-1 text-xs min-w-0">
                <div className="flex items-center gap-2 font-semibold text-emerald-950 dark:text-emerald-200">
                  <span>Companion Extension Active & Operational</span>
                  <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/15 text-[10px] text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300 rounded-full">
                    Ready
                  </Badge>
                </div>
                <p className="text-emerald-800/90 dark:text-emerald-200/80 leading-relaxed">
                  Local webhook forwards to <code className="font-mono font-medium text-emerald-950 dark:text-emerald-100 bg-emerald-500/15 px-1 py-0.5 rounded">localhost</code>, <code className="font-mono font-medium text-emerald-950 dark:text-emerald-100 bg-emerald-500/15 px-1 py-0.5 rounded">127.0.0.1</code>, and private RFC1918 subnets are dispatched cleanly with zero preflight blockages.
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-amber-800 dark:text-amber-300 shadow-xs">
              <AlertCircleIcon className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="space-y-1 text-xs min-w-0">
                <div className="flex items-center gap-2 font-semibold text-amber-950 dark:text-amber-200">
                  <span>Extension Bridge Not Detected</span>
                  <Badge variant="outline" className="border-amber-500/40 bg-amber-500/15 text-[10px] text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 rounded-full">
                    Offline
                  </Badge>
                </div>
                <p className="text-amber-800/90 dark:text-amber-200/80 leading-relaxed">
                  Browser security requires loading the extension to tunnel webhooks to your local machine without cross-origin rejections.
                </p>
              </div>
            </div>
          )}

          {/* Option 1: Chrome Web Store (Recommended 1-Click Install) */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 shadow-xs">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 shadow-2xs font-bold text-base">
                🌐
              </div>
              <div className="truncate">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-foreground">Chrome Web Store</span>
                  <Badge variant="outline" className="border-emerald-500/40 bg-emerald-500/20 text-[10px] text-emerald-700 dark:text-emerald-300 font-semibold rounded-full px-1.5 py-0">
                    Recommended
                  </Badge>
                </div>
                <div className="text-[11px] text-muted-foreground">1-click install · Auto-updates · No dev mode required</div>
              </div>
            </div>
            <Button asChild size="sm" className="gap-1.5 shrink-0 h-9 rounded-xl font-medium shadow-xs active:scale-[0.98] transition-all cursor-pointer bg-emerald-600 hover:bg-emerald-500 text-white">
              <a
                href="https://chromewebstore.google.com/detail/wireshed-interceptor/ihhganipdaackglgkaginoefenfllome"
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLinkIcon className="size-3.5" />
                <span>Add to Chrome</span>
              </a>
            </Button>
          </div>

          {/* Option 2: Download Zip / Manual Developer Mode */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-border/80 bg-muted/20 p-3.5 shadow-xs">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-background border border-border/80 text-foreground shadow-2xs">
                <FolderArchiveIcon className="size-5 text-primary" />
              </div>
              <div className="truncate">
                <div className="text-xs font-semibold text-foreground">Manual Offline Archive</div>
                <div className="text-[11px] text-muted-foreground">wireshed-interceptor.zip · For air-gapped or offline dev</div>
              </div>
            </div>
            <Button asChild size="sm" variant="outline" className="gap-2 shrink-0 h-9 rounded-xl font-medium shadow-xs active:scale-[0.98] transition-all cursor-pointer">
              <a href="/wireshed-interceptor.zip" download="wireshed-interceptor.zip">
                <DownloadIcon className="size-3.5" />
                <span>Download .zip</span>
              </a>
            </Button>
          </div>

          {/* Step-by-step Installation Instructions */}
          <div className="space-y-3 rounded-2xl border border-border/80 bg-card/60 p-4 shadow-xs">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Quick Setup (60 seconds)
            </div>

            <ol className="space-y-3 text-xs text-muted-foreground">
              <li className="flex items-start gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 font-mono text-[11px] font-semibold text-primary ring-1 ring-primary/20">
                  1
                </span>
                <div className="pt-0.5 leading-relaxed">
                  <span className="font-semibold text-foreground">Extract archive:</span> Download and unzip{' '}
                  <code className="font-mono text-foreground font-medium bg-muted px-1.5 py-0.5 rounded-md border border-border/60">wireshed-interceptor.zip</code> into an accessible folder on your system.
                </div>
              </li>

              <li className="flex items-start gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 font-mono text-[11px] font-semibold text-primary ring-1 ring-primary/20">
                  2
                </span>
                <div className="space-y-2 pt-0.5 leading-relaxed">
                  <div>
                    <span className="font-semibold text-foreground">Open browser extensions:</span> Enable{' '}
                    <strong className="text-foreground">Developer mode</strong> in your browser&apos;s extension manager.
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] text-foreground bg-muted/80 px-2 py-0.5 rounded-md border border-border/60">chrome://extensions</span>
                    <CopyButton value="chrome://extensions" label="Copy URL" size="icon-xs" />
                    <span className="text-[11px] text-muted-foreground">(Paste in navigation address bar)</span>
                  </div>
                </div>
              </li>

              <li className="flex items-start gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 font-mono text-[11px] font-semibold text-primary ring-1 ring-primary/20">
                  3
                </span>
                <div className="pt-0.5 leading-relaxed">
                  <span className="font-semibold text-foreground">Load unpacked:</span> Select{' '}
                  <strong className="text-foreground">Load unpacked</strong> and select the unzipped directory. Return here and click &ldquo;Test Bridge Connection&rdquo;.
                </div>
              </li>
            </ol>
          </div>

          <div className="rounded-xl border border-border/60 bg-muted/20 px-3.5 py-2.5 text-[11px] text-muted-foreground leading-relaxed">
            <strong className="text-foreground">Monorepo Developer Tip:</strong> You can also load unpacked directly from{' '}
            <code className="font-mono text-foreground font-medium bg-muted px-1.5 py-0.5 rounded border border-border/60">extension/</code> in your local repository checkout without downloading the zip archive.
          </div>
        </div>

        <DialogFooter className="flex-row items-center justify-between sm:justify-between pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleCheck}
            disabled={checking}
            className="gap-2 text-xs h-9 rounded-xl cursor-pointer active:scale-95 transition-[color,background-color,border-color,box-shadow,transform]"
          >
            <RefreshCwIcon className={`size-3.5 ${checking ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />
            <span>{checking ? 'Testing Bridge…' : 'Test Bridge Connection'}</span>
          </Button>

          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="h-9 gap-2 rounded-xl font-medium cursor-pointer active:scale-95 transition-[color,background-color,border-color,box-shadow,transform] shadow-xs text-xs inline-flex items-center"
          >
            <span>Done</span>
            <Kbd className="rounded px-1.5 py-0.5 text-[10px] bg-primary-foreground/20 text-primary-foreground border-0 font-mono">
              Esc
            </Kbd>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
