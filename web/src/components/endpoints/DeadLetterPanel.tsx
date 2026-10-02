import { useEffect, useMemo, useState } from 'react'
import { ChevronDownIcon, InboxIcon, RotateCcwIcon, TrashIcon } from 'lucide-react'
import { useDeadLetters } from '../../hooks/useDeadLetters'
import { useReplayJob, useReplayJobs } from '../../hooks/useReplayJobs'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

type Props = {
  slug: string
}

export function DeadLetterPanel({ slug }: Props) {
  const { events, total, discard, requeue, isLoading } = useDeadLetters(slug)
  const { jobs, create } = useReplayJobs(slug)
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [activeJobId, setActiveJobId] = useState<string | null>(null)
  const { job: activeJob } = useReplayJob(activeJobId)

  useEffect(() => {
    setSelected(new Set())
    setMessage(null)
    setError(null)
    setActiveJobId(null)
  }, [slug])

  const latestJob = useMemo(() => {
    if (activeJob) return activeJob
    return jobs[0] ?? null
  }, [activeJob, jobs])

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function handleDiscard() {
    setBusy(true)
    setError(null)
    try {
      const ids = selected.size > 0 ? Array.from(selected) : undefined
      const result = await discard(ids)
      setSelected(new Set())
      setMessage(`Discarded ${result.discarded}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Discard failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleRequeue() {
    setBusy(true)
    setError(null)
    try {
      const ids = selected.size > 0 ? Array.from(selected) : undefined
      const result = await requeue(ids)
      setSelected(new Set())
      setMessage(`Requeued ${result.requeued}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Requeue failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleReplayMatching() {
    setBusy(true)
    setError(null)
    try {
      const job = await create({ status: 'DEAD_LETTERED' })
      setActiveJobId(job.id)
      setMessage(`Replay job ${job.id.slice(0, 8)} started`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Replay failed')
    } finally {
      setBusy(false)
    }
  }

  if (!open && total === 0 && !isLoading) {
    return null
  }

  return (
    <div className="shrink-0 border-b border-border bg-card px-4 py-2">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-1.5 text-xs font-medium text-foreground"
        >
          <InboxIcon className="size-3.5" />
          Dead letters
          <Badge variant={total > 0 ? 'destructive' : 'secondary'} className="h-4 px-1 font-mono text-[10px]">
            {total}
          </Badge>
          <ChevronDownIcon className={`size-3 transition ${open ? 'rotate-180' : ''}`} />
        </button>
        {open ? (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 gap-1 px-2 text-xs"
              disabled={busy}
              onClick={() => void handleReplayMatching()}
            >
              <RotateCcwIcon className="size-3" />
              Replay matching…
            </Button>
          </div>
        ) : null}
      </div>

      {open ? (
        <div className="mt-2 space-y-2">
          {events.length === 0 ? (
            <p className="text-xs text-muted-foreground">No dead-lettered events.</p>
          ) : (
            <>
              <div className="max-h-36 overflow-y-auto rounded border border-border divide-y divide-border">
                {events.map((ev) => (
                  <label
                    key={ev.id}
                    className="flex cursor-pointer items-center gap-2 px-2 py-1.5 text-xs hover:bg-muted/40"
                  >
                    <input
                      type="checkbox"
                      checked={selected.has(ev.id)}
                      onChange={() => toggle(ev.id)}
                      className="size-3.5 accent-primary"
                    />
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {ev.id.slice(0, 8)}
                    </span>
                    <span className="truncate">
                      {ev.method} {ev.path}
                    </span>
                    <span className="ml-auto shrink-0 text-[10px] text-muted-foreground">
                      {new Date(ev.received_at).toLocaleString()}
                    </span>
                  </label>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1 px-2 text-xs"
                  disabled={busy}
                  onClick={() => void handleRequeue()}
                >
                  <RotateCcwIcon className="size-3" />
                  Requeue {selected.size > 0 ? `(${selected.size})` : 'all'}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="h-7 gap-1 px-2 text-xs"
                  disabled={busy}
                  onClick={() => void handleDiscard()}
                >
                  <TrashIcon className="size-3" />
                  Discard {selected.size > 0 ? `(${selected.size})` : 'all'}
                </Button>
              </div>
            </>
          )}

          {latestJob ? (
            <div className="rounded border border-border bg-muted/30 px-2 py-1.5 text-[11px]">
              <span className="font-medium">Replay {latestJob.id.slice(0, 8)}</span>
              <Badge variant="outline" className="ml-2 h-4 px-1 font-mono text-[9px]">
                {latestJob.status}
              </Badge>
              <span className="ml-2 text-muted-foreground">
                {latestJob.dispatched_count}/{latestJob.total_events} dispatched
                {latestJob.failed_count > 0 ? ` · ${latestJob.failed_count} failed` : ''}
              </span>
            </div>
          ) : null}

          {message ? <p className="m-0 text-[11px] text-emerald-600">{message}</p> : null}
          {error ? <p className="m-0 text-[11px] text-destructive">{error}</p> : null}
        </div>
      ) : null}
    </div>
  )
}
