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
    <div className="shrink-0 px-3 sm:px-4 pb-2 border-b border-border/50 bg-background/50 backdrop-blur-md">
      <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-1.5 shadow-2xs">
        <div className="rounded-[calc(1rem-2px)] border border-rose-500/15 bg-card/90 p-3 shadow-[inset_0_1px_1px_rgba(255,255,255,0.06)]">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="group flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer transition-colors hover:text-rose-600 dark:hover:text-rose-400"
            >
              <div className="flex size-6 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 shadow-2xs">
                <InboxIcon className="size-3.5" aria-hidden="true" />
              </div>
              <span>Dead Letter Storage</span>
              <Badge variant={total > 0 ? 'destructive' : 'secondary'} className="h-4.5 rounded-full px-1.5 font-mono text-[9px] tabular-nums">
                {total}
              </Badge>
              <ChevronDownIcon className={`size-3 text-muted-foreground transition-transform duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {open ? (
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1 rounded-full px-2.5 text-xs font-medium cursor-pointer transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-accent/80 active:scale-[0.98]"
                  disabled={busy}
                  onClick={() => void handleReplayMatching()}
                >
                  <RotateCcwIcon className="size-3" aria-hidden="true" />
                  <span>Replay matching…</span>
                </Button>
              </div>
            ) : null}
          </div>

          {open ? (
            <div className="mt-3 space-y-2.5 border-t border-border/40 pt-2.5">
              {events.length === 0 ? (
                <p className="text-xs text-muted-foreground">No dead-lettered events currently queued.</p>
              ) : (
                <>
                  <div className="max-h-40 overflow-y-auto rounded-xl border border-border/60 divide-y divide-border/50 bg-muted/20">
                    {events.map((ev) => (
                      <label
                        key={ev.id}
                        className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-xs transition-colors hover:bg-muted/40"
                      >
                        <input
                          type="checkbox"
                          checked={selected.has(ev.id)}
                          onChange={() => toggle(ev.id)}
                          className="size-3.5 rounded accent-primary cursor-pointer"
                        />
                        <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                          {ev.id.slice(0, 8)}
                        </span>
                        <span className="truncate font-mono text-xs font-medium text-foreground">
                          {ev.method} {ev.path}
                        </span>
                        <span className="ml-auto shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums">
                          {new Date(ev.received_at).toLocaleTimeString()}
                        </span>
                      </label>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7.5 gap-1.5 rounded-full px-3 text-xs font-medium cursor-pointer transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-accent/80 active:scale-[0.98]"
                      disabled={busy}
                      onClick={() => void handleRequeue()}
                    >
                      <RotateCcwIcon className="size-3" aria-hidden="true" />
                      <span>Requeue {selected.size > 0 ? `(${selected.size})` : 'All'}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      className="h-7.5 gap-1.5 rounded-full px-3 text-xs font-medium cursor-pointer transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-[0.98]"
                      disabled={busy}
                      onClick={() => void handleDiscard()}
                    >
                      <TrashIcon className="size-3" aria-hidden="true" />
                      <span>Discard {selected.size > 0 ? `(${selected.size})` : 'All'}</span>
                    </Button>
                  </div>
                </>
              )}

              {latestJob ? (
                <div className="flex items-center justify-between rounded-xl border border-border/60 bg-muted/40 px-3 py-1.5 font-mono text-[11px] tabular-nums">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-foreground">Replay {latestJob.id.slice(0, 8)}</span>
                    <Badge variant="outline" className="h-4.5 rounded-full px-1.5 text-[9px] uppercase">
                      {latestJob.status}
                    </Badge>
                  </div>
                  <span className="text-muted-foreground">
                    {latestJob.dispatched_count}/{latestJob.total_events} dispatched
                    {latestJob.failed_count > 0 ? ` · ${latestJob.failed_count} failed` : ''}
                  </span>
                </div>
              ) : null}

              {message ? <p className="m-0 text-xs font-medium text-emerald-600 dark:text-emerald-400">{message}</p> : null}
              {error ? <p className="m-0 text-xs font-medium text-destructive">{error}</p> : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
