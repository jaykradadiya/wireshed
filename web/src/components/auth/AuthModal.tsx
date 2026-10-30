import { useEffect, useState } from 'react'
import { useSWRConfig } from 'swr'
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  LogOutIcon,
  MailIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UserIcon,
} from 'lucide-react'
import type { User } from '../../types'
import { claimEndpoints, login, signup } from '../../lib/api'
import { clearAuthToken, setAuthToken } from '../../lib/auth'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

type Props = {
  open: boolean
  onClose: () => void
  user: User | null
  onAuthChange: (user: User | null) => void
  pendingInvite?: boolean
}

export function AuthModal({ open, onClose, user, onAuthChange, pendingInvite = false }: Props) {
  const { mutate } = useSWRConfig()
  const [tab, setTab] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [claimStatus, setClaimStatus] = useState<string | null>(null)

  useEffect(() => {
    if (open && pendingInvite) setTab('login')
  }, [open, pendingInvite])

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const res = await login(email, password)
      setAuthToken(res.token)
      onAuthChange(res.user)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const res = await signup(email, password)
      setAuthToken(res.token)
      onAuthChange(res.user)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleClaim() {
    setBusy(true)
    setClaimStatus(null)
    setError(null)
    try {
      const res = await claimEndpoints()
      setClaimStatus(`Successfully claimed ${res.claimed} endpoint(s) to your account.`)
      await mutate((key) => Array.isArray(key) && key[0] === 'endpoints')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Claim failed')
    } finally {
      setBusy(false)
    }
  }

  function handleLogout() {
    clearAuthToken()
    onAuthChange(null)
    onClose()
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md overflow-hidden">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/20 shrink-0">
              <UserIcon className="size-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary ring-1 ring-primary/20">
                  {user ? 'Account Session' : 'Authentication'}
                </span>
              </div>
              <DialogTitle className="text-lg">
                {user ? 'Account Profile' : pendingInvite ? 'Accept invitation' : 'Sign in to WireShed'}
              </DialogTitle>
            </div>
          </div>
          <DialogDescription className="pt-1 text-xs leading-relaxed">
            {user
              ? 'Manage your active session, view assigned privileges, and link guest endpoints created on this device.'
              : pendingInvite
                ? 'Sign in or register with your invited email address to join the organization workspace.'
                : 'Authenticate to protect webhooks, sync endpoints across devices, and collaborate with your team.'}
          </DialogDescription>
        </DialogHeader>

        {user ? (
          <div className="space-y-4 pt-1 min-w-0">
            <div className="rounded-2xl border border-border/80 bg-muted/20 p-4 shadow-xs min-w-0 overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 min-w-0">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="font-semibold text-foreground text-sm tracking-tight break-all" title={user.email}>
                    {user.email}
                  </div>
                  <div className="text-xs text-muted-foreground tabular-nums">
                    Joined on {new Date(user.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                  </div>
                </div>
                <Badge
                  variant={user.role === 'super_admin' ? 'default' : 'secondary'}
                  className="capitalize font-medium text-xs px-2.5 py-0.5 rounded-full shrink-0 self-start"
                >
                  {user.role === 'super_admin' ? (
                    <span className="flex items-center gap-1.5">
                      <ShieldCheckIcon className="size-3.5 text-amber-500" /> Super Admin
                    </span>
                  ) : (
                    'Registered User'
                  )}
                </Badge>
              </div>
            </div>

            {error ? (
              <div className="flex items-center gap-2 rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircleIcon className="size-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            {claimStatus ? (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
                <CheckCircle2Icon className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>{claimStatus}</span>
              </div>
            ) : null}

            <div className="flex flex-col gap-2.5 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleClaim()}
                disabled={busy}
                className="h-9 gap-2 rounded-xl cursor-pointer active:scale-[0.98] transition-all"
              >
                <SparklesIcon className="size-3.5 text-amber-500" />
                Claim Guest Endpoints on this Device
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={handleLogout}
                className="h-9 gap-2 rounded-xl cursor-pointer active:scale-[0.98] transition-all shadow-xs"
              >
                <LogOutIcon className="size-3.5" />
                Sign out
              </Button>
            </div>
          </div>
        ) : (
          <Tabs value={tab} onValueChange={(v) => setTab(v as 'login' | 'signup')} className="pt-1">
            <TabsList className="grid h-10 w-full grid-cols-2 rounded-xl bg-muted/60 p-1">
              <TabsTrigger value="login" className="rounded-lg text-xs font-medium cursor-pointer">
                Login
              </TabsTrigger>
              <TabsTrigger value="signup" className="rounded-lg text-xs font-medium cursor-pointer">
                Sign up
              </TabsTrigger>
            </TabsList>

            {pendingInvite ? (
              <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-border/80 bg-muted/30 p-3 text-xs text-muted-foreground leading-relaxed">
                <MailIcon className="size-4 text-primary shrink-0 mt-0.5" />
                <span>Please use the exact email address this invitation was addressed to.</span>
              </div>
            ) : null}

            {error ? (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircleIcon className="size-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            <TabsContent value="login" className="space-y-4 pt-3">
              <form onSubmit={(e) => void handleLogin(e)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="login-email" className="text-xs font-medium">Email address</Label>
                  <Input
                    id="login-email"
                    name="email"
                    type="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    spellCheck={false}
                    required
                    className="h-9 rounded-xl text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="login-password" className="text-xs font-medium">Password</Label>
                  <Input
                    id="login-password"
                    name="password"
                    type="password"
                    placeholder="••••••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                    className="h-9 rounded-xl text-xs"
                  />
                </div>
                <Button type="submit" className="w-full h-9 rounded-xl font-medium shadow-xs active:scale-[0.98] transition-[color,background-color,border-color,box-shadow,transform] cursor-pointer" disabled={busy}>
                  {busy ? 'Signing in…' : 'Sign in'}
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="signup" className="space-y-4 pt-3">
              <form onSubmit={(e) => void handleSignup(e)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="signup-email" className="text-xs font-medium">Email address</Label>
                  <Input
                    id="signup-email"
                    name="email"
                    type="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    spellCheck={false}
                    required
                    className="h-9 rounded-xl text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="signup-password" className="text-xs font-medium">Password</Label>
                  <Input
                    id="signup-password"
                    name="password"
                    type="password"
                    placeholder="Create a strong password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    required
                    className="h-9 rounded-xl text-xs"
                  />
                </div>
                <Button type="submit" className="w-full h-9 rounded-xl font-medium shadow-xs active:scale-[0.98] transition-[color,background-color,border-color,box-shadow,transform] cursor-pointer" disabled={busy}>
                  {busy ? 'Creating…' : 'Create account'}
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  )
}
