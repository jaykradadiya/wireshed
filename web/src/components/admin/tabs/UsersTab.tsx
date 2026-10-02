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
import { Card } from '@/components/ui/card'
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
        <Card className="border-border/80 p-3 shadow-2xs">
          <div className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
            <UsersIcon className="size-3.5 text-primary" /> Total Accounts
          </div>
          <div className="text-xl font-bold text-foreground mt-0.5">{stats.total}</div>
          <div className="text-[10px] text-muted-foreground">Registered developers & admins</div>
        </Card>
        <Card className="border-border/80 p-3 shadow-2xs">
          <div className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
            <ShieldAlertIcon className="size-3.5 text-amber-500" /> Super Administrators
          </div>
          <div className="text-xl font-bold text-foreground mt-0.5">{stats.superAdmins}</div>
          <div className="text-[10px] text-muted-foreground">Platform governance access</div>
        </Card>
        <Card className="border-border/80 p-3 shadow-2xs">
          <div className="text-[11px] font-medium text-muted-foreground flex items-center gap-1.5">
            <UserCheckIcon className="size-3.5 text-emerald-500" /> Standard Users
          </div>
          <div className="text-xl font-bold text-foreground mt-0.5">{stats.standardUsers}</div>
          <div className="text-[10px] text-muted-foreground">Tenant developers & workspace members</div>
        </Card>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-lg border border-border bg-card p-3">
        <div className="relative w-full sm:w-72">
          <SearchIcon className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
          <Input
            placeholder="Search email or user ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 pl-8 text-xs bg-background"
          />
        </div>

        <div className="flex items-center rounded-md border border-border bg-background p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setRoleFilter('all')}
            className={`px-2.5 py-1 rounded-sm transition ${
              roleFilter === 'all'
                ? 'bg-primary text-primary-foreground font-medium'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            All ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setRoleFilter('super_admin')}
            className={`px-2.5 py-1 rounded-sm transition ${
              roleFilter === 'super_admin'
                ? 'bg-primary text-primary-foreground font-medium'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Super Admins ({stats.superAdmins})
          </button>
          <button
            type="button"
            onClick={() => setRoleFilter('user')}
            className={`px-2.5 py-1 rounded-sm transition ${
              roleFilter === 'user'
                ? 'bg-primary text-primary-foreground font-medium'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Users ({stats.standardUsers})
          </button>
        </div>
      </div>

      {/* Users Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden shadow-xs">
        <div className="border-b border-border bg-muted/30 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground flex justify-between items-center">
          <span>Registered Accounts ({filteredUsers.length})</span>
          <span>Role & Impersonation Management</span>
        </div>

        <div className="divide-y divide-border">
          {filteredUsers.length === 0 ? (
            <div className="p-12 text-center text-xs text-muted-foreground">
              No registered users match your criteria.
            </div>
          ) : (
            filteredUsers.map((u) => {
              const isSuperAdmin = u.role === 'super_admin'
              const initials = u.email ? u.email.slice(0, 2).toUpperCase() : 'U'

              return (
                <div key={u.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 hover:bg-muted/20 transition">
                  <div className="flex items-center gap-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-semibold">
                      {initials}
                    </div>
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-foreground">{u.email}</span>
                        <Badge
                          variant={isSuperAdmin ? 'default' : 'secondary'}
                          className={`text-[10px] capitalize ${
                            isSuperAdmin
                              ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                              : ''
                          }`}
                        >
                          {isSuperAdmin ? 'Super Admin' : 'Standard User'}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span className="font-mono text-[11px]">{u.id}</span>
                        <CopyButton value={u.id} label="Copy User ID" />
                        <span>·</span>
                        <span>Joined {new Date(u.created_at).toLocaleDateString()}</span>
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
                        className="h-8 gap-1.5 px-3 text-xs border-amber-500/30 text-amber-600 hover:bg-amber-500/10 dark:text-amber-400"
                      >
                        <EyeIcon className="size-3.5" />
                        Impersonate User
                      </Button>
                    ) : (
                      <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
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

      {/* Impersonation Confirmation Dialog */}
      <AlertDialog
        open={Boolean(confirmImpersonateUser)}
        onOpenChange={(open) => !open && setConfirmImpersonateUser(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
              <ShieldAlertIcon className="size-5" />
              Impersonate {confirmImpersonateUser?.email}?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-muted-foreground space-y-2">
              <p>
                You are about to generate an impersonation session token for{' '}
                <strong className="text-foreground">{confirmImpersonateUser?.email}</strong>.
              </p>
              <p>
                Your browser will switch to their user workspace and view their endpoints, webhooks, and private settings. You can safely exit impersonation at any time via the top banner.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (confirmImpersonateUser) {
                  onImpersonate(confirmImpersonateUser.id)
                  setConfirmImpersonateUser(null)
                }
              }}
              className="bg-amber-600 hover:bg-amber-700 text-white"
            >
              Confirm Impersonation
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
