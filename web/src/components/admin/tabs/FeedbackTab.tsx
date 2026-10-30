import { useEffect, useState, useMemo, useCallback } from 'react'
import {
  BugIcon,
  LightbulbIcon,
  SparklesIcon,
  MessageSquareIcon,
  SearchIcon,
  RefreshCwIcon,
  ClockIcon,
  UserIcon,
  Trash2Icon,
  CheckCircle2Icon,
  LayersIcon,
  CalendarIcon,
  SaveIcon,
  EyeIcon,
} from 'lucide-react'
import {
  deleteAdminFeedback,
  getAdminFeedback,
  updateAdminFeedback,
} from '../../../lib/api'
import type {
  FeedbackCategory,
  FeedbackItem,
  FeedbackSeverity,
  FeedbackStats,
  FeedbackStatus,
} from '../../../types'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { toast } from 'sonner'
import { Kbd } from '@/components/ui/kbd'

const STATUS_CONFIG: Record<
  FeedbackStatus,
  { label: string; color: string; badgeVariant: 'default' | 'secondary' | 'destructive' | 'outline' }
> = {
  open: { label: 'Open', color: 'text-amber-700 dark:text-amber-300 border-amber-500/30 bg-amber-500/10', badgeVariant: 'outline' },
  under_review: { label: 'Under Review', color: 'text-blue-700 dark:text-blue-300 border-blue-500/30 bg-blue-500/10', badgeVariant: 'secondary' },
  planned: { label: 'Planned', color: 'text-purple-700 dark:text-purple-300 border-purple-500/30 bg-purple-500/10', badgeVariant: 'secondary' },
  in_progress: { label: 'In Progress', color: 'text-cyan-700 dark:text-cyan-300 border-cyan-500/30 bg-cyan-500/10', badgeVariant: 'default' },
  resolved: { label: 'Resolved', color: 'text-emerald-700 dark:text-emerald-300 border-emerald-500/30 bg-emerald-500/10', badgeVariant: 'default' },
  closed: { label: 'Closed', color: 'text-muted-foreground border-border/80 bg-muted/40', badgeVariant: 'outline' },
}

const CATEGORY_CONFIG: Record<
  FeedbackCategory,
  { label: string; icon: typeof BugIcon; color: string }
> = {
  bug: { label: 'Bug Report', icon: BugIcon, color: 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/30' },
  feature_request: { label: 'Feature Request', icon: LightbulbIcon, color: 'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/30' },
  improvement: { label: 'Improvement', icon: SparklesIcon, color: 'text-blue-700 dark:text-blue-300 bg-blue-500/10 border-blue-500/30' },
  general: { label: 'Feedback', icon: MessageSquareIcon, color: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30' },
}

export function FeedbackTab() {
  const [items, setItems] = useState<FeedbackItem[]>([])
  const [stats, setStats] = useState<FeedbackStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [search, setSearch] = useState('')

  // Detail Modal state
  const [selectedItem, setSelectedItem] = useState<FeedbackItem | null>(null)
  const [editStatus, setEditStatus] = useState<FeedbackStatus>('open')
  const [editSeverity, setEditSeverity] = useState<FeedbackSeverity>('medium')
  const [editNotes, setEditNotes] = useState('')
  const [savingDetail, setSavingDetail] = useState(false)

  // Delete dialog state
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await getAdminFeedback({
        category: categoryFilter !== 'all' ? categoryFilter : undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        search: search.trim() || undefined,
        limit: 100,
      })
      setItems(res.items || [])
      setStats(res.stats || null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load feedback')
    } finally {
      setLoading(false)
    }
  }, [categoryFilter, statusFilter, search])

  useEffect(() => {
    loadData()
  }, [loadData])

  const openDetail = (item: FeedbackItem) => {
    setSelectedItem(item)
    setEditStatus(item.status)
    setEditSeverity(item.severity)
    setEditNotes(item.admin_notes || '')
  }

  const handleSaveDetail = async () => {
    if (!selectedItem) return
    setSavingDetail(true)
    try {
      const updated = await updateAdminFeedback(selectedItem.id, {
        status: editStatus,
        severity: editSeverity,
        admin_notes: editNotes,
      })
      setSelectedItem(updated)
      setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)))
      toast.success('Feedback updated')
      // Refresh stats if status changed
      if (editStatus !== selectedItem.status) {
        loadData()
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update feedback')
    } finally {
      setSavingDetail(false)
    }
  }

  const handleDelete = async () => {
    if (!deletingId) return
    setDeleting(true)
    try {
      await deleteAdminFeedback(deletingId)
      setItems((prev) => prev.filter((it) => it.id !== deletingId))
      if (selectedItem?.id === deletingId) {
        setSelectedItem(null)
      }
      toast.success('Feedback submission deleted')
      loadData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete feedback')
    } finally {
      setDeleting(false)
      setDeletingId(null)
    }
  }

  const filteredItems = useMemo(() => {
    return items
  }, [items])

  return (
    <div className="space-y-4">
      {/* Top Stats Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {/* Total */}
        <div className="group rounded-2xl border border-border/80 bg-card/60 p-1.5 shadow-2xs backdrop-blur-sm transition-all duration-200 hover:border-primary/30">
          <div className="flex h-full flex-col justify-between rounded-xl border border-border/50 bg-card/50 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Total Submissions
              </span>
              <div className="flex size-6 items-center justify-center rounded-md border border-border/80 bg-muted/60 text-muted-foreground">
                <LayersIcon className="size-3.5" aria-hidden="true" />
              </div>
            </div>
            <div className="mt-2">
              <div className="font-mono text-2xl font-bold tracking-tight tabular-nums text-foreground">
                {stats?.total ?? items.length}
              </div>
              <p className="mt-0.5 text-[10px] text-muted-foreground">All feedback items</p>
            </div>
          </div>
        </div>

        {/* Open */}
        <div className="group rounded-2xl border border-border/80 bg-card/60 p-1.5 shadow-2xs backdrop-blur-sm transition-all duration-200 hover:border-amber-500/30">
          <div className="flex h-full flex-col justify-between rounded-xl border border-border/50 bg-card/50 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Open
              </span>
              <div className="flex size-6 items-center justify-center rounded-md border border-amber-500/20 bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <ClockIcon className="size-3.5" aria-hidden="true" />
              </div>
            </div>
            <div className="mt-2">
              <div className="font-mono text-2xl font-bold tracking-tight tabular-nums text-amber-700 dark:text-amber-300">
                {stats?.open ?? 0}
              </div>
              <p className="mt-0.5 text-[10px] text-muted-foreground">Pending triage</p>
            </div>
          </div>
        </div>

        {/* Bugs */}
        <div className="group rounded-2xl border border-border/80 bg-card/60 p-1.5 shadow-2xs backdrop-blur-sm transition-all duration-200 hover:border-rose-500/30">
          <div className="flex h-full flex-col justify-between rounded-xl border border-border/50 bg-card/50 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Bugs
              </span>
              <div className="flex size-6 items-center justify-center rounded-md border border-rose-500/20 bg-rose-500/10 text-rose-600 dark:text-rose-400">
                <BugIcon className="size-3.5" aria-hidden="true" />
              </div>
            </div>
            <div className="mt-2">
              <div className="font-mono text-2xl font-bold tracking-tight tabular-nums text-rose-700 dark:text-rose-300">
                {stats?.bugs ?? 0}
              </div>
              <p className="mt-0.5 text-[10px] text-muted-foreground">Defect reports</p>
            </div>
          </div>
        </div>

        {/* Features */}
        <div className="group rounded-2xl border border-border/80 bg-card/60 p-1.5 shadow-2xs backdrop-blur-sm transition-all duration-200 hover:border-blue-500/30">
          <div className="flex h-full flex-col justify-between rounded-xl border border-border/50 bg-card/50 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Features
              </span>
              <div className="flex size-6 items-center justify-center rounded-md border border-blue-500/20 bg-blue-500/10 text-blue-600 dark:text-blue-400">
                <LightbulbIcon className="size-3.5" aria-hidden="true" />
              </div>
            </div>
            <div className="mt-2">
              <div className="font-mono text-2xl font-bold tracking-tight tabular-nums text-blue-700 dark:text-blue-300">
                {stats?.feature_requests ?? 0}
              </div>
              <p className="mt-0.5 text-[10px] text-muted-foreground">User requests</p>
            </div>
          </div>
        </div>

        {/* Resolved */}
        <div className="group rounded-2xl border border-border/80 bg-card/60 p-1.5 shadow-2xs backdrop-blur-sm transition-all duration-200 hover:border-emerald-500/30">
          <div className="flex h-full flex-col justify-between rounded-xl border border-border/50 bg-card/50 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Resolved
              </span>
              <div className="flex size-6 items-center justify-center rounded-md border border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2Icon className="size-3.5" aria-hidden="true" />
              </div>
            </div>
            <div className="mt-2">
              <div className="font-mono text-2xl font-bold tracking-tight tabular-nums text-emerald-700 dark:text-emerald-300">
                {stats?.resolved ?? 0}
              </div>
              <p className="mt-0.5 text-[10px] text-muted-foreground">Completed items</p>
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="rounded-2xl border border-border/80 bg-card/60 p-1.5 shadow-2xs backdrop-blur-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-border/50 bg-card/40 p-3">
          <div className="flex flex-1 items-center gap-2 flex-wrap">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <SearchIcon className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" aria-hidden="true" />
              <Input
                name="feedback-search"
                aria-label="Search title, description, email"
                autoComplete="off"
                spellCheck={false}
                placeholder="Search title, description, email…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-8 pl-8 text-xs bg-background/80 border-border/80 focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>

            <Select value={categoryFilter} onValueChange={(v) => setCategoryFilter(v)}>
              <SelectTrigger className="h-8 w-36 text-xs bg-background/80 border-border/80 focus-visible:ring-1 focus-visible:ring-ring">
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs cursor-pointer">All Categories</SelectItem>
                <SelectItem value="bug" className="text-xs cursor-pointer">Bugs</SelectItem>
                <SelectItem value="feature_request" className="text-xs cursor-pointer">Features</SelectItem>
                <SelectItem value="improvement" className="text-xs cursor-pointer">Improvements</SelectItem>
                <SelectItem value="general" className="text-xs cursor-pointer">Feedback</SelectItem>
              </SelectContent>
            </Select>

            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v)}>
              <SelectTrigger className="h-8 w-36 text-xs bg-background/80 border-border/80 focus-visible:ring-1 focus-visible:ring-ring">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" className="text-xs cursor-pointer">All Statuses</SelectItem>
                <SelectItem value="open" className="text-xs cursor-pointer">Open</SelectItem>
                <SelectItem value="under_review" className="text-xs cursor-pointer">Under Review</SelectItem>
                <SelectItem value="planned" className="text-xs cursor-pointer">Planned</SelectItem>
                <SelectItem value="in_progress" className="text-xs cursor-pointer">In Progress</SelectItem>
                <SelectItem value="resolved" className="text-xs cursor-pointer">Resolved</SelectItem>
                <SelectItem value="closed" className="text-xs cursor-pointer">Closed</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={loadData}
            disabled={loading}
            className="h-8 gap-1.5 text-xs shrink-0 cursor-pointer shadow-2xs border-border/80 bg-background/80"
          >
            <RefreshCwIcon className={`size-3 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Submissions List */}
      <div className="rounded-2xl border border-border/80 bg-card/60 p-1.5 shadow-sm backdrop-blur-md">
        <div className="rounded-xl border border-border/50 bg-background/50 overflow-hidden">
          {loading && items.length === 0 ? (
            <div className="py-14 text-center text-xs text-muted-foreground flex flex-col items-center justify-center gap-2">
              <RefreshCwIcon className="size-5 animate-spin text-muted-foreground" aria-hidden="true" />
              Loading feedback items…
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-14 text-center space-y-2">
              <div className="inline-flex size-10 items-center justify-center rounded-xl border border-border bg-muted/40 text-muted-foreground">
                <MessageSquareIcon className="size-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-medium text-foreground">No feedback submissions found</p>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                No reports match your current filter criteria. Try adjusting the category or search filter.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {filteredItems.map((item) => {
                const catConfig = CATEGORY_CONFIG[item.category] || CATEGORY_CONFIG.general
                const CatIcon = catConfig.icon
                const statusConfig = STATUS_CONFIG[item.status] || STATUS_CONFIG.open
                const formattedDate = new Date(item.created_at).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })

                return (
                  <div
                    key={item.id}
                    onClick={() => openDetail(item)}
                    className="flex items-center justify-between p-4 hover:bg-muted/30 cursor-pointer transition-colors duration-150 gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div
                        className={`inline-flex size-8 shrink-0 items-center justify-center rounded-lg border ${catConfig.color}`}
                      >
                        <CatIcon className="size-4" aria-hidden="true" />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm text-foreground truncate">
                            {item.title}
                          </span>
                          <Badge
                            variant="outline"
                            className={`text-[10px] uppercase font-semibold tracking-wider ${statusConfig.color}`}
                          >
                            {statusConfig.label}
                          </Badge>
                          {item.category === 'bug' ? (
                            <Badge
                              variant="outline"
                              className={`text-[10px] uppercase font-mono ${
                                item.severity === 'critical'
                                  ? 'border-rose-500/70 text-rose-700 dark:text-rose-300 font-bold bg-rose-500/15'
                                  : item.severity === 'high'
                                  ? 'border-amber-500/60 text-amber-700 dark:text-amber-300 bg-amber-500/10'
                                  : 'border-border/80 text-muted-foreground'
                              }`}
                            >
                              {item.severity}
                            </Badge>
                          ) : null}
                        </div>

                        <p className="text-xs text-muted-foreground line-clamp-1">
                          {item.description}
                        </p>

                        <div className="flex items-center gap-3 text-[11px] text-muted-foreground flex-wrap">
                          <span className="flex items-center gap-1">
                            <UserIcon className="size-3" aria-hidden="true" />
                            {item.user_email || item.contact_email || (item.device_id ? `Guest (${item.device_id.slice(0, 8)})` : 'Anonymous')}
                          </span>
                          <span>•</span>
                          <span className="flex items-center gap-1 font-mono tabular-nums">
                            <CalendarIcon className="size-3" aria-hidden="true" />
                            {formattedDate}
                          </span>
                          {item.admin_notes ? (
                            <>
                              <span>•</span>
                              <span className="text-indigo-600 dark:text-indigo-400 font-medium">Has notes</span>
                            </>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openDetail(item)}
                        aria-label="View feedback details"
                        className="size-8 p-0 text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        <EyeIcon className="size-4" aria-hidden="true" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeletingId(item.id)}
                        aria-label="Delete feedback item"
                        className="size-8 p-0 text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 dark:hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2Icon className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Detail & Edit Modal */}
      {selectedItem ? (
        <Dialog open={!!selectedItem} onOpenChange={(open) => !open && setSelectedItem(null)}>
          <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto sm:rounded-2xl border-border/80 bg-card/95 p-6 shadow-xl backdrop-blur-md">
            <DialogHeader className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="outline" className="capitalize text-xs font-semibold border-border/80 bg-muted/50">
                  {selectedItem.category.replace('_', ' ')}
                </Badge>
                <Badge
                  variant="outline"
                  className={`text-xs ${STATUS_CONFIG[selectedItem.status]?.color || ''}`}
                >
                  {STATUS_CONFIG[selectedItem.status]?.label || selectedItem.status}
                </Badge>
                {selectedItem.category === 'bug' ? (
                  <Badge variant="outline" className="text-xs uppercase font-mono">
                    {selectedItem.severity}
                  </Badge>
                ) : null}
              </div>
              <DialogTitle className="text-lg font-bold text-foreground pt-1">
                {selectedItem.title}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground font-mono tabular-nums">
                Submitted on {new Date(selectedItem.created_at).toLocaleString()}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2">
              {/* Description Body */}
              <div className="rounded-xl border border-border/70 bg-muted/30 p-4 text-sm text-foreground whitespace-pre-wrap leading-relaxed">
                {selectedItem.description}
              </div>

              {/* Submitter details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl border border-border/60 bg-muted/20 p-3 space-y-1">
                  <span className="font-semibold text-muted-foreground uppercase text-[10px] tracking-wider">
                    Submitter Info
                  </span>
                  <div className="text-foreground">
                    {selectedItem.user_email ? (
                      <div className="font-medium">{selectedItem.user_email} (Account User)</div>
                    ) : selectedItem.contact_email ? (
                      <div>{selectedItem.contact_email} (Provided Email)</div>
                    ) : (
                      <div className="text-muted-foreground">Anonymous guest</div>
                    )}
                  </div>
                  {selectedItem.device_id ? (
                    <div className="text-[11px] text-muted-foreground font-mono">
                      Device ID: <code>{selectedItem.device_id}</code>
                    </div>
                  ) : null}
                </div>

                <div className="rounded-xl border border-border/60 bg-muted/20 p-3 space-y-1">
                  <span className="font-semibold text-muted-foreground uppercase text-[10px] tracking-wider">
                    Context & Metadata
                  </span>
                  {selectedItem.metadata && Object.keys(selectedItem.metadata).length > 0 ? (
                    <div className="space-y-0.5 text-[11px] text-muted-foreground font-mono">
                      {selectedItem.metadata.page_url ? (
                        <div className="truncate">URL: {String(selectedItem.metadata.page_url)}</div>
                      ) : null}
                      {selectedItem.metadata.viewport ? (
                        <div>Viewport: {String(selectedItem.metadata.viewport)}</div>
                      ) : null}
                      {selectedItem.metadata.active_endpoint ? (
                        <div>Active Endpoint: {String(selectedItem.metadata.active_endpoint)}</div>
                      ) : null}
                    </div>
                  ) : (
                    <div className="text-muted-foreground">No client metadata attached</div>
                  )}
                </div>
              </div>

              {/* Status & Severity Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div className="space-y-1.5">
                  <label htmlFor="feedback-edit-status" className="text-xs font-semibold text-foreground">
                    Update Status
                  </label>
                  <Select
                    value={editStatus}
                    onValueChange={(val) => setEditStatus(val as FeedbackStatus)}
                  >
                    <SelectTrigger id="feedback-edit-status" className="text-xs bg-background/80 border-border/80 focus-visible:ring-1 focus-visible:ring-ring">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="open" className="text-xs cursor-pointer">Open</SelectItem>
                      <SelectItem value="under_review" className="text-xs cursor-pointer">Under Review</SelectItem>
                      <SelectItem value="planned" className="text-xs cursor-pointer">Planned</SelectItem>
                      <SelectItem value="in_progress" className="text-xs cursor-pointer">In Progress</SelectItem>
                      <SelectItem value="resolved" className="text-xs cursor-pointer">Resolved</SelectItem>
                      <SelectItem value="closed" className="text-xs cursor-pointer">Closed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="feedback-edit-severity" className="text-xs font-semibold text-foreground">
                    Severity Level
                  </label>
                  <Select
                    value={editSeverity}
                    onValueChange={(val) => setEditSeverity(val as FeedbackSeverity)}
                  >
                    <SelectTrigger id="feedback-edit-severity" className="text-xs bg-background/80 border-border/80 focus-visible:ring-1 focus-visible:ring-ring">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low" className="text-xs cursor-pointer">Low</SelectItem>
                      <SelectItem value="medium" className="text-xs cursor-pointer">Medium</SelectItem>
                      <SelectItem value="high" className="text-xs cursor-pointer">High</SelectItem>
                      <SelectItem value="critical" className="text-xs cursor-pointer">Critical</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Admin Notes */}
              <div className="space-y-1.5">
                <label htmlFor="feedback-admin-notes" className="text-xs font-semibold text-foreground">
                  Internal Admin Notes
                </label>
                <textarea
                  id="feedback-admin-notes"
                  rows={3}
                  placeholder="Add internal notes, resolution details, or tracking ticket URLs…"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full rounded-xl border border-border/80 bg-background/80 p-3 text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-ring leading-relaxed"
                />
              </div>
            </div>

            <DialogFooter className="flex items-center justify-between sm:justify-between w-full pt-2">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setDeletingId(selectedItem.id)}
                className="gap-1.5 text-xs cursor-pointer shadow-xs"
              >
                <Trash2Icon className="size-3.5" aria-hidden="true" />
                Delete
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedItem(null)}
                  className="text-xs cursor-pointer gap-2 inline-flex items-center"
                >
                  <span>Cancel</span>
                  <Kbd className="rounded px-1.5 py-0.5 text-[10px] bg-muted/80 border border-border/80 text-muted-foreground font-mono">
                    Esc
                  </Kbd>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveDetail}
                  disabled={savingDetail}
                  className="gap-1.5 text-xs cursor-pointer shadow-xs"
                >
                  <SaveIcon className="size-3.5" aria-hidden="true" />
                  {savingDetail ? 'Saving…' : 'Save Changes'}
                </Button>
              </div>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Delete Confirmation Alert */}
      <AlertDialog open={!!deletingId} onOpenChange={(open) => !open && setDeletingId(null)}>
        <AlertDialogContent className="rounded-2xl border border-border/80 bg-card/95 p-6 shadow-xl backdrop-blur-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-rose-600 dark:text-rose-400">
              Delete feedback submission?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-muted-foreground pt-1">
              Are you sure you want to permanently delete this feedback submission? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="pt-2">
            <AlertDialogCancel disabled={deleting} className="cursor-pointer gap-2 inline-flex items-center">
              <span>Cancel</span>
              <Kbd className="rounded px-1.5 py-0.5 text-[10px] bg-muted/80 border border-border/80 text-muted-foreground font-mono">
                Esc
              </Kbd>
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault()
                handleDelete()
              }}
              className="bg-rose-600 hover:bg-rose-700 text-white cursor-pointer shadow-xs"
            >
              {deleting ? 'Deleting…' : 'Delete Submission'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
