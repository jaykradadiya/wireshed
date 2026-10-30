import { useState, useId } from 'react'
import {
  BugIcon,
  LightbulbIcon,
  SparklesIcon,
  MessageSquareIcon,
  CheckCircle2Icon,
  InfoIcon,
  Loader2Icon,
  AlertTriangleIcon,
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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Kbd } from '@/components/ui/kbd'
import { submitFeedback } from '../../lib/api'
import { toast } from 'sonner'
import type { FeedbackCategory, FeedbackItem, FeedbackSeverity, User } from '../../types'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  user: User | null
  activeEndpointSlug?: string | null
}

const CATEGORIES: {
  key: FeedbackCategory
  label: string
  icon: typeof BugIcon
  desc: string
  color: string
}[] = [
  {
    key: 'bug',
    label: 'Bug Report',
    icon: BugIcon,
    desc: 'Something is broken or behaving unexpectedly',
    color: 'text-rose-500 border-rose-500/30 bg-rose-500/10 hover:border-rose-500/60',
  },
  {
    key: 'feature_request',
    label: 'Feature Request',
    icon: LightbulbIcon,
    desc: 'Ideas for new capabilities, tools, or integrations',
    color: 'text-amber-500 border-amber-500/30 bg-amber-500/10 hover:border-amber-500/60',
  },
  {
    key: 'improvement',
    label: 'Improvement',
    icon: SparklesIcon,
    desc: 'Enhance existing workflows, UI, or performance',
    color: 'text-blue-500 border-blue-500/30 bg-blue-500/10 hover:border-blue-500/60',
  },
  {
    key: 'general',
    label: 'Feedback',
    icon: MessageSquareIcon,
    desc: 'General comments, praises, or questions',
    color: 'text-emerald-500 border-emerald-500/30 bg-emerald-500/10 hover:border-emerald-500/60',
  },
]

const SEVERITIES: { key: FeedbackSeverity; label: string; color: string }[] = [
  { key: 'low', label: 'Low', color: 'border-slate-500/40 text-slate-400' },
  { key: 'medium', label: 'Medium', color: 'border-blue-500/50 text-blue-400' },
  { key: 'high', label: 'High', color: 'border-amber-500/60 text-amber-400' },
  { key: 'critical', label: 'Critical', color: 'border-rose-500/70 text-rose-400 font-semibold' },
]

export function FeedbackModal({ open, onOpenChange, user, activeEndpointSlug }: Props) {
  const [category, setCategory] = useState<FeedbackCategory>('bug')
  const [severity, setSeverity] = useState<FeedbackSeverity>('medium')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [contactEmail, setContactEmail] = useState(user?.email || '')
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [submittedItem, setSubmittedItem] = useState<FeedbackItem | null>(null)

  const titleId = useId()
  const descId = useId()
  const emailId = useId()

  const handleReset = () => {
    setTitle('')
    setDescription('')
    setSubmittedItem(null)
    setCategory('bug')
    setSeverity('medium')
    setContactEmail(user?.email || '')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) {
      toast.error('Please enter a title or summary')
      return
    }
    if (!description.trim()) {
      toast.error('Please provide a description')
      return
    }

    setSubmitting(true)
    try {
      const metadata: Record<string, unknown> = {}
      if (includeDiagnostics && typeof window !== 'undefined') {
        metadata.page_url = window.location.href
        metadata.viewport = `${window.innerWidth}x${window.innerHeight}`
        metadata.screen = `${window.screen.width}x${window.screen.height}`
        metadata.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
        if (activeEndpointSlug) {
          metadata.active_endpoint = activeEndpointSlug
        }
      }

      const item = await submitFeedback({
        category,
        title: title.trim(),
        description: description.trim(),
        severity: category === 'bug' ? severity : undefined,
        contact_email: contactEmail.trim() || undefined,
        metadata: Object.keys(metadata).length > 0 ? metadata : undefined,
      })

      setSubmittedItem(item)
      toast.success('Feedback submitted successfully. Thank you!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to submit feedback')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          handleReset()
        }
        onOpenChange(next)
      }}
    >
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto sm:rounded-2xl border-border/80 bg-card/95 p-6 shadow-2xl backdrop-blur-xl">
        {submittedItem ? (
          <div className="py-6 text-center space-y-4">
            <div className="inline-flex size-16 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 shadow-inner">
              <CheckCircle2Icon className="size-8 animate-in zoom-in-75 duration-300" />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-center gap-2 mb-1">
                <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/20">
                  Feedback Received
                </span>
              </div>
              <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
                Thank You for Your Feedback!
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground leading-relaxed">
                Your report has been logged to the engineering backlog. Reference token:{' '}
                <code className="text-xs px-2 py-0.5 rounded-lg bg-muted/80 font-mono font-medium text-foreground border border-border/60">
                  {submittedItem.id.slice(0, 8)}
                </code>
              </DialogDescription>
            </div>
            <div className="p-4 rounded-xl bg-muted/30 border border-border/70 text-left text-xs space-y-2 shadow-xs">
              <div className="font-semibold text-foreground flex items-center justify-between">
                <span className="text-sm">{submittedItem.title}</span>
                <Badge variant="outline" className="capitalize text-[10px] rounded-full px-2">
                  {submittedItem.category.replace('_', ' ')}
                </Badge>
              </div>
              <p className="text-muted-foreground leading-relaxed line-clamp-3">{submittedItem.description}</p>
            </div>
            <div className="flex items-center justify-center gap-2.5 pt-2">
              <Button variant="outline" size="sm" onClick={handleReset} className="rounded-xl h-9 cursor-pointer active:scale-95 transition-all">
                Send Another Note
              </Button>
              <Button size="sm" onClick={() => onOpenChange(false)} className="rounded-xl h-9 cursor-pointer active:scale-95 transition-all shadow-xs">
                Dismiss
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <DialogHeader className="space-y-1 text-left">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-500 ring-1 ring-indigo-500/20 shrink-0">
                  <MessageSquareIcon className="size-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="rounded-full bg-indigo-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 ring-1 ring-indigo-500/20">
                      Product Intelligence
                    </span>
                  </div>
                  <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
                    Share Feedback & Report Issues
                  </DialogTitle>
                </div>
              </div>
              <DialogDescription className="text-xs text-muted-foreground leading-relaxed pt-1">
                Help us refine WireShed. Report bugs, propose feature ideas, or request improvements directly to the development team.
              </DialogDescription>
            </DialogHeader>

            {/* Category selection */}
            <div className="space-y-2 pt-1">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Feedback Category
              </Label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {CATEGORIES.map((c) => {
                  const Icon = c.icon
                  const isSelected = category === c.key
                  return (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => setCategory(c.key)}
                      className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border p-3 text-center transition-all cursor-pointer active:scale-95 ${
                        isSelected
                          ? `${c.color} border-current bg-background shadow-sm ring-1 ring-current/20`
                          : 'border-border/60 bg-muted/20 text-muted-foreground hover:bg-muted/40 hover:text-foreground'
                      }`}
                    >
                      <Icon className="size-4 shrink-0" />
                      <span className="text-xs font-semibold leading-none">{c.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Severity selector (shown for bugs) */}
            {category === 'bug' ? (
              <div className="space-y-2 rounded-xl border border-rose-500/20 bg-rose-500/5 p-3.5 shadow-xs">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold text-rose-500 flex items-center gap-1.5">
                    <AlertTriangleIcon className="size-3.5" />
                    Severity Assessment
                  </Label>
                  <span className="text-[11px] text-muted-foreground">What is the operational impact?</span>
                </div>
                <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                  {SEVERITIES.map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => setSeverity(s.key)}
                      className={`py-1.5 px-2 rounded-lg text-xs text-center border transition-all cursor-pointer active:scale-95 ${
                        severity === s.key
                          ? `bg-background ${s.color} border-current shadow-xs font-medium ring-1 ring-current/20`
                          : 'border-border/50 text-muted-foreground hover:bg-muted/40'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Title field */}
            <div className="space-y-1.5">
              <Label htmlFor={titleId} className="text-xs font-medium text-foreground">
                Title / Summary <span className="text-rose-500">*</span>
              </Label>
              <Input
                id={titleId}
                type="text"
                placeholder={
                  category === 'bug'
                    ? 'e.g. Webhook events not streaming in real time'
                    : category === 'feature_request'
                    ? 'e.g. Export payload as cURL command'
                    : 'e.g. Faster filter response time'
                }
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={255}
                required
                className="h-9 rounded-xl text-xs bg-background border-border/80"
              />
            </div>

            {/* Description field */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor={descId} className="text-xs font-medium text-foreground">
                  Detailed Description <span className="text-rose-500">*</span>
                </Label>
                <span className="text-[10px] text-muted-foreground tabular-nums">
                  {description.length} / 5000
                </span>
              </div>
              <textarea
                id={descId}
                name="feedback-description"
                rows={3}
                placeholder={
                  category === 'bug'
                    ? 'Describe what happened, steps to reproduce, and what you expected…'
                    : category === 'feature_request'
                    ? 'Explain the feature you would like to see and why it would be helpful…'
                    : 'Tell us how we can make WireShed better for you…'
                }
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={5000}
                required
                className="w-full rounded-xl border border-border/80 bg-background p-3 text-xs text-foreground placeholder:text-muted-foreground/60 outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:border-primary resize-y min-h-[85px] leading-relaxed"
              />
            </div>

            {/* Contact Email */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor={emailId} className="text-xs font-medium text-foreground">
                  Contact Email <span className="text-[10px] text-muted-foreground font-normal">(optional)</span>
                </Label>
                {user ? (
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">Logged in session</span>
                ) : null}
              </div>
              <Input
                id={emailId}
                name="email"
                autoComplete="email"
                spellCheck={false}
                type="email"
                placeholder="your.email@example.com"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="h-9 rounded-xl text-xs bg-background border-border/80"
              />
            </div>

            {/* Diagnostics details checkbox */}
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3 shadow-xs">
              <label className="flex items-start gap-2.5 cursor-pointer text-xs select-none">
                <input
                  type="checkbox"
                  checked={includeDiagnostics}
                  onChange={(e) => setIncludeDiagnostics(e.target.checked)}
                  className="mt-0.5 size-3.5 rounded border-border accent-primary cursor-pointer"
                />
                <div className="space-y-0.5">
                  <span className="font-medium text-foreground flex items-center gap-1.5">
                    <InfoIcon className="size-3.5 text-muted-foreground" />
                    Attach browser & system context
                  </span>
                  <p className="text-[11px] text-muted-foreground leading-snug">
                    Includes current page URL, browser dimensions, and active endpoint slug to help resolve technical bugs faster.
                  </p>
                </div>
              </label>
            </div>

            <DialogFooter className="gap-2 sm:gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onOpenChange(false)}
                disabled={submitting}
                className="h-9 gap-2 rounded-xl cursor-pointer active:scale-95 transition-all text-xs inline-flex items-center"
              >
                <span>Cancel</span>
                <Kbd className="rounded px-1.5 py-0.5 text-[10px] bg-muted/80 border border-border/80 text-muted-foreground font-mono">
                  Esc
                </Kbd>
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={submitting || !title.trim() || !description.trim()}
                className="h-9 rounded-xl gap-2 font-medium shadow-xs active:scale-[0.98] transition-all cursor-pointer text-xs"
              >
                {submitting ? (
                  <>
                    <Loader2Icon className="size-3.5 animate-spin" />
                    Submitting…
                  </>
                ) : (
                  'Submit Feedback'
                )}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
