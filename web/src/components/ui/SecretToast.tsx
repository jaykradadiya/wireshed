import { useEffect } from 'react'
import { toast } from 'sonner'
import { CopyButton } from './CopyButton'
import { Button } from '@/components/ui/button'

type Props = {
  slug: string
  secret: string
  publicUrl: string
  onDismiss: () => void
}

export function SecretToast({ slug, secret, publicUrl, onDismiss }: Props) {
  useEffect(() => {
    const id = toast.custom(
      (toastId) => (
        <div className="w-[min(100vw-2rem,24rem)] rounded-lg border border-border bg-card p-3 text-card-foreground shadow-md">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-sm font-semibold">Endpoint created</div>
              <p className="mt-1 mb-0 text-xs text-muted-foreground">
                Copy the URL. Secret is saved in this browser for forwarding.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => {
                toast.dismiss(toastId)
                onDismiss()
              }}
            >
              Dismiss
            </Button>
          </div>
          <div className="mt-3 flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <span className="w-16 shrink-0 text-[11px] uppercase tracking-wide text-muted-foreground">
                URL
              </span>
              <code className="min-w-0 flex-1 truncate font-mono text-xs text-emerald-600 dark:text-emerald-400">
                {publicUrl}
              </code>
              <CopyButton value={publicUrl} />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-16 shrink-0 text-[11px] uppercase tracking-wide text-muted-foreground">
                Slug
              </span>
              <code className="min-w-0 flex-1 truncate font-mono text-xs text-foreground">
                {slug}
              </code>
              <CopyButton value={slug} />
            </div>
            <div className="flex items-center gap-2">
              <span className="w-16 shrink-0 text-[11px] uppercase tracking-wide text-muted-foreground">
                Secret
              </span>
              <code className="min-w-0 flex-1 truncate font-mono text-xs text-foreground">
                {secret}
              </code>
              <CopyButton value={secret} label="Copy secret" />
            </div>
          </div>
        </div>
      ),
      { duration: Infinity, position: 'bottom-right' },
    )

    return () => {
      toast.dismiss(id)
    }
  }, [slug, secret, publicUrl, onDismiss])

  return null
}
