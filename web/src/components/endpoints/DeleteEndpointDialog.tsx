import { Trash2Icon } from 'lucide-react'
import { Kbd } from '@/components/ui/kbd'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  endpointName: string
  endpointSlug: string
  busy?: boolean
  onConfirm: () => void
}

export function DeleteEndpointDialog({
  open,
  onOpenChange,
  endpointName,
  endpointSlug,
  busy = false,
  onConfirm,
}: Props) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-destructive/10 text-destructive ring-1 ring-destructive/20 size-11 rounded-xl">
            <Trash2Icon className="size-5" aria-hidden="true" />
          </AlertDialogMedia>
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-destructive ring-1 ring-destructive/20">
                Destructive Action
              </span>
            </div>
            <AlertDialogTitle className="text-lg">Delete endpoint?</AlertDialogTitle>
          </div>
          <AlertDialogDescription className="text-xs leading-relaxed pt-1 space-y-2">
            <p>
              Are you sure you want to delete <strong className="font-semibold text-foreground">&ldquo;{endpointName}&rdquo;</strong>{' '}
              (<code className="rounded-md bg-muted/80 px-1.5 py-0.5 font-mono text-[11px] text-foreground font-medium border border-border/60">/h/{endpointSlug}</code>)?
            </p>
            <p className="text-muted-foreground/90">
              All captured payloads, webhook history, and live event streams for this endpoint will be permanently erased. This action cannot be undone.
            </p>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="pt-2">
          <AlertDialogCancel disabled={busy} className="cursor-pointer gap-2 inline-flex items-center">
            <span>Cancel</span>
            <Kbd className="rounded px-1.5 py-0.5 text-[10px] bg-muted/80 border border-border/80 text-muted-foreground font-mono">
              Esc
            </Kbd>
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={busy}
            onClick={(e) => {
              e.preventDefault()
              onConfirm()
            }}
            className="cursor-pointer shadow-xs"
          >
            {busy ? 'Deleting…' : 'Delete Endpoint'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
