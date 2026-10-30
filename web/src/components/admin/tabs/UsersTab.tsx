import { useMemo, useState } from 'react'
import {
  EyeIcon,
  SearchIcon,
  ShieldAlertIcon,
  UserCheckIcon,
  UsersIcon,
} from 'lucide-react'
import type { User } from '../../../types'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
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
import { CopyButton } from '@/components/ui/CopyButton'
import { Kbd } from '@/components/ui/kbd'

type Props = {
  users: User[]
  onImpersonate: (userId: string) => void
}

type RoleFilter = 'all' | 'super_admin' | 'user'

export function UsersTab({ users, onImpersonate }: Props) {
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all')
  const [confirmImpersonateUser, setConfirmImpersonateUser] = useState<User | null>(null)

  const stats = useMemo(() => {
    const total = users.length
    const superAdmins = users.filter((u) => u.role === 'super_admin').length
    const standardUsers = users.filter((u) => u.role !== 'super_admin').length
    return { total, superAdmins, standardUsers }
  }, [users])

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const searchLower = search.toLowerCase()
      const matchesSearch =
        u.email.toLowerCase().includes(searchLower) || u.id.toLowerCase().includes(searchLower)
      const matchesRole =
        roleFilter === 'all'
          ? true
          : roleFilter === 'super_admin'
          ? u.role === 'super_admin'
          : u.role !== 'super_admin'

      return matchesSearch && matchesRole
    })
  }, [users, search, roleFilter])

  return (
    <div className="space-y-4">
      {/* Top Stats Banner */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {/* Total Accounts */}
        <div className="group rounded-2xl border border-border/80 bg-card/60 p-1.5 shadow-2xs backdrop-blur-sm transition-all duration-200 hover:border-primary/30">
          <div className="flex h-full flex-col justify-between rounded-xl border border-border/50 bg-card/50 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Total Accounts
              </span>
              <div className="flex size-7 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
                <UsersIcon className="size-3.5" aria-hidden="true" />
              </div>
            </div>
            <div className="mt-3">
              <div className="font-mono text-2xl font-bold tracking-tight tabular-nums text-foreground">
                {stats.total.toLocaleString()}
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Registered developers & admins
              </p>
            </div>
          </div>
        </div>

        {/* Super Administrators */}
        <div className="group rounded-2xl border border-border/80 bg-card/60 p-1.5 shadow-2xs backdrop-blur-sm transition-all duration-200 hover:border-amber-500/30">
          <div className="flex h-full flex-col justify-between rounded-xl border border-border/50 bg-card/50 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Super Administrators
              </span>
              <div className="flex size-7 items-center justify-center rounded-lg border border-amber-500/20 bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <ShieldAlertIcon className="size-3.5" aria-hidden="true" />
              </div>
            </div>
            <div className="mt-3">
              <div className="font-mono text-2xl font-bold tracking-tight tabular-nums text-amber-700 dark:text-amber-300">
                {stats.superAdmins.toLocaleString()}
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Platform governance access
              </p>
            </div>
          </div>
        </div>

        {/* Standard Users */}
        <div className="group rounded-2xl border border-border/80 bg-card/60 p-1.5 shadow-2xs backdrop-blur-sm transition-all duration-200 hover:border-emerald-500/30">
          <div className="flex h-full flex-col justify-between rounded-xl border border-border/50 bg-card/50 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                Standard Users
              </span>
              <div className="flex size-7 items-center justify-center rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <UserCheckIcon className="size-3.5" aria-hidden="true" />
              </div>
            </div>
            <div className="mt-3">
              <div className="font-mono text-2xl font-bold tracking-tight tabular-nums text-emerald-700 dark:text-emerald-300">
                {stats.standardUsers.toLocaleString()}
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Tenant developers & workspace members
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Filter and Search Toolbar */}
      <div className="rounded-2xl border border-border/80 bg-card/60 p-1.5 shadow-2xs backdrop-blur-sm">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-xl border border-border/50 bg-card/40 p-3">
          <div className="relative w-full sm:w-80">
            <SearchIcon className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" aria-hidden="true" />
            <Input
              name="user-search"
              aria-label="Search email or user ID"
              autoComplete="off"
              spellCheck={false}
              placeholder="Search email or user ID…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 pl-8 text-xs bg-background/80 border-border/80 focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>

          <div className="flex items-center rounded-lg border border-border/80 bg-background/80 p-0.5 text-xs shadow-2xs">
            <button
              type="button"
              onClick={() => setRoleFilter('all')}
              className={`px-3 py-1 rounded-md text-[11px] font-medium transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
                roleFilter === 'all'
                  ? 'bg-primary text-primary-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              All (<span className="font-mono tabular-nums">{users.length}</span>)
            </button>
            <button
              type="button"
              onClick={() => setRoleFilter('super_admin')}
              className={`px-3 py-1 rounded-md text-[11px] font-medium transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
                roleFilter === 'super_admin'
                  ? 'bg-primary text-primary-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Super Admins (<span className="font-mono tabular-nums">{stats.superAdmins}</span>)
            </button>
            <button
              type="button"
              onClick={() => setRoleFilter('user')}
              className={`px-3 py-1 rounded-md text-[11px] font-medium transition-all duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] cursor-pointer ${
                roleFilter === 'user'
                  ? 'bg-primary text-primary-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Users (<span className="font-mono tabular-nums">{stats.standardUsers}</span>)
            </button>
          </div>
        </div>
      </div>

      {/* Users Table / Master List */}
      <div className="rounded-2xl border border-border/80 bg-card/60 p-1.5 shadow-sm backdrop-blur-md">
        <div className="rounded-xl border border-border/50 bg-background/50 overflow-hidden">
          <div className="border-b border-border/70 bg-muted/30 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground flex justify-between items-center">
            <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-foreground">
              Registered Accounts ({filteredUsers.length})
            </span>
            <span className="text-[11px] font-mono text-muted-foreground">
              Role & Impersonation Management
            </span>
          </div>

          <div className="divide-y divide-border/60">
            {filteredUsers.length === 0 ? (
              <div className="py-14 text-center space-y-2">
                <div className="inline-flex size-10 items-center justify-center rounded-xl border border-border bg-muted/40 text-muted-foreground">
                  <UsersIcon className="size-5" aria-hidden="true" />
                </div>
                <p className="text-sm font-medium text-foreground">No registered users match your criteria</p>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  Try clearing your search query or selecting a different role filter.
                </p>
              </div>
            ) : (
              filteredUsers.map((u) => {
                const isSuperAdmin = u.role === 'super_admin'
                const initials = u.email ? u.email.slice(0, 2).toUpperCase() : 'U'

                return (
                  <div
                    key={u.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 hover:bg-muted/30 transition-colors duration-150"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-muted/50 font-mono text-xs font-semibold text-foreground shadow-2xs">
                        {initials}
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm text-foreground">{u.email}</span>
                          <Badge
                            variant={isSuperAdmin ? 'default' : 'secondary'}
                            className={`text-[10px] capitalize ${
                              isSuperAdmin
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                                : 'bg-muted/60 text-muted-foreground border-border/60'
                            }`}
                          >
                            {isSuperAdmin ? 'Super Admin' : 'Standard User'}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <span className="font-mono text-[11px] text-muted-foreground">{u.id}</span>
                          <CopyButton value={u.id} label="Copy User ID" />
                          <span>·</span>
                          <span className="font-mono tabular-nums text-[11px]">
                            Joined {new Date(u.created_at).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-start sm:self-center">
                      {!isSuperAdmin ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setConfirmImpersonateUser(u)}
                          className="h-8 gap-1.5 px-3 text-xs border-amber-500/30 text-amber-700 hover:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/15 transition-colors cursor-pointer"
                        >
                          <EyeIcon className="size-3.5" aria-hidden="true" />
                          Impersonate User
                        </Button>
                      ) : (
                        <span className="rounded-md border border-border/60 bg-muted/40 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                          Primary Administrator
                        </span>
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>

      {/* Impersonation Confirmation Dialog */}
      <AlertDialog
        open={Boolean(confirmImpersonateUser)}
        onOpenChange={(open) => !open && setConfirmImpersonateUser(null)}
      >
        <AlertDialogContent className="rounded-2xl border border-border/80 bg-card/95 p-6 shadow-xl backdrop-blur-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
              <ShieldAlertIcon className="size-5 shrink-0" aria-hidden="true" />
              Impersonate {confirmImpersonateUser?.email}?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-muted-foreground space-y-2 pt-1">
              <p>
                You are about to generate an impersonation session token for{' '}
                <strong className="text-foreground">{confirmImpersonateUser?.email}</strong>.
              </p>
              <p>
                Your browser will switch to their user workspace and view their endpoints, webhooks, and private settings. You can safely exit impersonation at any time via the top banner.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="pt-2">
            <AlertDialogCancel className="cursor-pointer gap-2 inline-flex items-center">
              <span>Cancel</span>
              <Kbd className="rounded px-1.5 py-0.5 text-[10px] bg-muted/80 border border-border/80 text-muted-foreground font-mono">
                Esc
              </Kbd>
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirmImpersonateUser) {
                  onImpersonate(confirmImpersonateUser.id)
                  setConfirmImpersonateUser(null)
                }
              }}
              className="bg-amber-600 hover:bg-amber-700 text-white cursor-pointer shadow-xs"
            >
              Confirm Impersonation
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
