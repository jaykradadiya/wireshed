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

const STATUS_CONFIG: Record<
  FeedbackStatus,
  { label: string; color: string; badgeVariant: 'default' | 'secondary' | 'destructive' | 'outline' }
> = {
  open: { label: 'Open', color: 'text-amber-500 border-amber-500/30 bg-amber-500/10', badgeVariant: 'outline' },
  under_review: { label: 'Under Review', color: 'text-blue-500 border-blue-500/30 bg-blue-500/10', badgeVariant: 'secondary' },
  planned: { label: 'Planned', color: 'text-purple-500 border-purple-500/30 bg-purple-500/10', badgeVariant: 'secondary' },
  in_progress: { label: 'In Progress', color: 'text-cyan-500 border-cyan-500/30 bg-cyan-500/10', badgeVariant: 'default' },
  resolved: { label: 'Resolved', color: 'text-emerald-500 border-emerald-500/30 bg-emerald-500/10', badgeVariant: 'default' },
  closed: { label: 'Closed', color: 'text-muted-foreground border-border bg-muted/40', badgeVariant: 'outline' },
}

const CATEGORY_CONFIG: Record<
  FeedbackCategory,
  { label: string; icon: typeof BugIcon; color: string }
> = {
  bug: { label: 'Bug Report', icon: BugIcon, color: 'text-rose-500 bg-rose-500/10 border-rose-500/30' },
  feature_request: { label: 'Feature Request', icon: LightbulbIcon, color: 'text-amber-500 bg-amber-500/10 border-amber-500/30' },
  improvement: { label: 'Improvement', icon: SparklesIcon, color: 'text-blue-500 bg-blue-500/10 border-blue-500/30' },
  general: { label: 'Feedback', icon: MessageSquareIcon, color: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/30' },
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
    <div className="space-y-5">
      {/* Top Stats Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">Total</span>
            <LayersIcon className="size-4" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-foreground">
            {stats?.total ?? items.length}
          </div>
        </div>

        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-amber-500">
            <span className="text-xs font-medium">Open</span>
            <ClockIcon className="size-4" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-amber-500">
            {stats?.open ?? 0}
          </div>
        </div>

        <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-rose-500">
            <span className="text-xs font-medium">Bugs</span>
            <BugIcon className="size-4" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-rose-500">
            {stats?.bugs ?? 0}
          </div>
        </div>

        <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-blue-500">
            <span className="text-xs font-medium">Features</span>
            <LightbulbIcon className="size-4" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-blue-500">
            {stats?.feature_requests ?? 0}
          </div>
        </div>

        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3.5 shadow-xs">
          <div className="flex items-center justify-between text-emerald-500">
            <span className="text-xs font-medium">Resolved</span>
            <CheckCircle2Icon className="size-4" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tracking-tight text-emerald-500">
            {stats?.resolved ?? 0}
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-border bg-card p-3 shadow-xs">
        <div className="flex flex-1 items-center gap-2">
          <div className="relative flex-1 max-w-sm">
            <SearchIcon className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
            <Input
              placeholder="Search title, desc, email…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 pl-8 text-xs bg-background"
            />
          </div>

          <Select value={categoryFilter} onValueChange={(v) => setCategoryFilter(v)}>
            <SelectTrigger className="h-8 w-36 text-xs bg-background">
              <SelectValue placeholder="All Categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">All Categories</SelectItem>
              <SelectItem value="bug" className="text-xs">Bugs</SelectItem>
              <SelectItem value="feature_request" className="text-xs">Features</SelectItem>
              <SelectItem value="improvement" className="text-xs">Improvements</SelectItem>
              <SelectItem value="general" className="text-xs">Feedback</SelectItem>
            </SelectContent>
          </Select>

          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v)}>
            <SelectTrigger className="h-8 w-36 text-xs bg-background">
              <SelectValue placeholder="All Statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">All Statuses</SelectItem>
              <SelectItem value="open" className="text-xs">Open</SelectItem>
              <SelectItem value="under_review" className="text-xs">Under Review</SelectItem>
              <SelectItem value="planned" className="text-xs">Planned</SelectItem>
              <SelectItem value="in_progress" className="text-xs">In Progress</SelectItem>
              <SelectItem value="resolved" className="text-xs">Resolved</SelectItem>
              <SelectItem value="closed" className="text-xs">Closed</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={loadData}
          disabled={loading}
          className="h-8 gap-1.5 text-xs shrink-0"
        >
          <RefreshCwIcon className={`size-3 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {/* Submissions List */}
      <div className="rounded-xl border border-border bg-card overflow-hidden shadow-xs">
        {loading && items.length === 0 ? (
          <div className="py-12 text-center text-sm text-muted-foreground flex flex-col items-center justify-center gap-2">
            <RefreshCwIcon className="size-5 animate-spin text-muted-foreground" />
            Loading feedback items…
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-14 text-center space-y-2">
            <div className="inline-flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <MessageSquareIcon className="size-6" />
            </div>
            <p className="text-sm font-medium text-foreground">No feedback submissions found</p>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              No reports match your current filter criteria. Try adjusting the category or search filter.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border">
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
                  className="flex items-center justify-between p-3.5 hover:bg-muted/40 cursor-pointer transition-colors gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div
                      className={`inline-flex size-8 shrink-0 items-center justify-center rounded-lg border ${catConfig.color}`}
                    >
                      <CatIcon className="size-4" />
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
                            className={`text-[10px] ${
                              item.severity === 'critical'
                                ? 'border-rose-500/70 text-rose-400 font-bold bg-rose-500/10'
                                : item.severity === 'high'
                                ? 'border-amber-500/60 text-amber-400'
                                : 'border-border text-muted-foreground'
                            }`}
                          >
                            {item.severity}
                          </Badge>
                        ) : null}
                      </div>

                      <p className="text-xs text-muted-foreground line-clamp-1">
                        {item.description}
                      </p>

                      <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <UserIcon className="size-3" />
                          {item.user_email || item.contact_email || (item.device_id ? `Guest (${item.device_id.slice(0, 8)})` : 'Anonymous')}
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                          <CalendarIcon className="size-3" />
                          {formattedDate}
                        </span>
                        {item.admin_notes ? (
                          <>
                            <span>•</span>
                            <span className="text-indigo-400 font-medium">Has notes</span>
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
                      className="size-8 p-0 text-muted-foreground hover:text-foreground"
                    >
                      <EyeIcon className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeletingId(item.id)}
                      className="size-8 p-0 text-rose-500 hover:text-rose-600 hover:bg-rose-500/10"
                    >
                      <Trash2Icon className="size-4" />
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Detail & Edit Modal */}
      {selectedItem ? (
        <Dialog open={!!selectedItem} onOpenChange={(open) => !open && setSelectedItem(null)}>
          <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto sm:rounded-xl border-border bg-card p-6">
            <DialogHeader className="space-y-1">
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="capitalize text-xs font-semibold">
                  {selectedItem.category.replace('_', ' ')}
                </Badge>
                <Badge
                  variant="outline"
                  className={`text-xs ${STATUS_CONFIG[selectedItem.status]?.color || ''}`}
                >
                  {STATUS_CONFIG[selectedItem.status]?.label || selectedItem.status}
                </Badge>
                {selectedItem.category === 'bug' ? (
                  <Badge variant="outline" className="text-xs uppercase">
                    {selectedItem.severity}
                  </Badge>
                ) : null}
              </div>
              <DialogTitle className="text-lg font-bold text-foreground pt-1">
                {selectedItem.title}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Submitted on {new Date(selectedItem.created_at).toLocaleString()}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2">
              {/* Description Body */}
              <div className="rounded-lg border border-border/80 bg-muted/30 p-3.5 text-sm text-foreground whitespace-pre-wrap">
                {selectedItem.description}
              </div>

              {/* Submitter details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg border border-border/60 bg-muted/20 p-2.5 space-y-1">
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
                    <div className="text-[11px] text-muted-foreground">
                      Device ID: <code className="font-mono">{selectedItem.device_id}</code>
                    </div>
                  ) : null}
                </div>

                <div className="rounded-lg border border-border/60 bg-muted/20 p-2.5 space-y-1">
                  <span className="font-semibold text-muted-foreground uppercase text-[10px] tracking-wider">
                    Context & Metadata
                  </span>
                  {selectedItem.metadata && Object.keys(selectedItem.metadata).length > 0 ? (
                    <div className="space-y-0.5 text-[11px] text-muted-foreground">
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
                  <label className="text-xs font-semibold text-foreground">Update Status</label>
                  <Select
                    value={editStatus}
                    onValueChange={(val) => setEditStatus(val as FeedbackStatus)}
                  >
                    <SelectTrigger className="text-xs bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="open" className="text-xs">Open</SelectItem>
                      <SelectItem value="under_review" className="text-xs">Under Review</SelectItem>
                      <SelectItem value="planned" className="text-xs">Planned</SelectItem>
                      <SelectItem value="in_progress" className="text-xs">In Progress</SelectItem>
                      <SelectItem value="resolved" className="text-xs">Resolved</SelectItem>
                      <SelectItem value="closed" className="text-xs">Closed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-foreground">Severity Level</label>
                  <Select
                    value={editSeverity}
                    onValueChange={(val) => setEditSeverity(val as FeedbackSeverity)}
                  >
                    <SelectTrigger className="text-xs bg-background">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low" className="text-xs">Low</SelectItem>
                      <SelectItem value="medium" className="text-xs">Medium</SelectItem>
                      <SelectItem value="high" className="text-xs">High</SelectItem>
                      <SelectItem value="critical" className="text-xs">Critical</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Admin Notes */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Internal Admin Notes</label>
                <textarea
                  rows={3}
                  placeholder="Add internal notes, resolution details, or tracking ticket URLs…"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full rounded-md border border-border bg-background p-2.5 text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>
            </div>

            <DialogFooter className="flex items-center justify-between sm:justify-between w-full pt-2">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setDeletingId(selectedItem.id)}
                className="gap-1.5 text-xs"
              >
                <Trash2Icon className="size-3.5" />
                Delete
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedItem(null)}
                  className="text-xs"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleSaveDetail}
                  disabled={savingDetail}
                  className="gap-1.5 text-xs"
                >
                  <SaveIcon className="size-3.5" />
                  {savingDetail ? 'Saving…' : 'Save Changes'}
                </Button>
              </div>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Delete Confirmation Alert */}
      <AlertDialog open={!!deletingId} onOpenChange={(open) => !open && setDeletingId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete feedback submission?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to permanently delete this feedback submission? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault()
                handleDelete()
              }}
            >
              {deleting ? 'Deleting…' : 'Delete Submission'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
