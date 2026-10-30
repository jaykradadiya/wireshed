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
  eventId: string
  busy?: boolean
  onConfirm: () => void
}

export function DeleteEventDialog({
  open,
  onOpenChange,
  eventId,
  busy = false,
  onConfirm,
}: Props) {
  const short = eventId.length > 8 ? eventId.slice(-8) : eventId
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
                Purge Message
              </span>
            </div>
            <AlertDialogTitle className="text-lg">Delete webhook message?</AlertDialogTitle>
          </div>
          <AlertDialogDescription className="text-xs leading-relaxed pt-1 space-y-2">
            <p>
              Are you sure you want to permanently delete event payload{' '}
              <code className="rounded-md bg-muted/80 px-1.5 py-0.5 font-mono text-[11px] text-foreground font-medium border border-border/60">
                #{short}
              </code>
              ?
            </p>
            <p className="text-muted-foreground/90">
              This will remove the recorded HTTP request headers, query parameters, body payload, and delivery logs from your endpoint stream.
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
            {busy ? 'Deleting…' : 'Delete Message'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
