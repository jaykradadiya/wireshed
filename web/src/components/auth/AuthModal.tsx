import { useEffect, useState } from 'react'
import { useSWRConfig } from 'swr'
import { CheckCircle2Icon, LogOutIcon, ShieldCheckIcon, UserIcon } from 'lucide-react'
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
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserIcon className="size-5 text-primary" />
            {user ? 'Account Profile' : pendingInvite ? 'Accept invitation' : 'Sign In or Register'}
          </DialogTitle>
          <DialogDescription>
            {user
              ? 'Manage your session and claim endpoints created on this device.'
              : pendingInvite
                ? 'Sign in or register with the invited email to join the organization.'
                : 'Create an account to protect private webhooks and manage endpoints across devices.'}
          </DialogDescription>
        </DialogHeader>

        {user ? (
          <div className="space-y-4 pt-2">
            <div className="rounded-lg border border-border bg-card p-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-medium text-foreground">{user.email}</div>
                  <div className="text-xs text-muted-foreground">
                    Joined {new Date(user.created_at).toLocaleDateString()}
                  </div>
                </div>
                <Badge
                  variant={user.role === 'super_admin' ? 'default' : 'secondary'}
                  className="capitalize"
                >
                  {user.role === 'super_admin' ? (
                    <span className="flex items-center gap-1">
                      <ShieldCheckIcon className="size-3" /> Super Admin
                    </span>
                  ) : (
                    'Registered User'
                  )}
                </Badge>
              </div>
            </div>

            {error ? (
              <div className="rounded-md bg-destructive/15 p-2 text-xs text-destructive">{error}</div>
            ) : null}

            {claimStatus ? (
              <div className="flex items-center gap-2 rounded-md bg-emerald-500/10 p-2 text-xs text-emerald-600 dark:text-emerald-400">
                <CheckCircle2Icon className="size-4 shrink-0" />
                {claimStatus}
              </div>
            ) : null}

            <div className="flex flex-col gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleClaim()}
                disabled={busy}
              >
                Claim Anonymous Endpoints on this Device
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={handleLogout}
                className="gap-2"
              >
                <LogOutIcon className="size-4" />
                Sign out
              </Button>
            </div>
          </div>
        ) : (
          <Tabs value={tab} onValueChange={(v) => setTab(v as 'login' | 'signup')} className="pt-2">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="login">Login</TabsTrigger>
              <TabsTrigger value="signup">Sign up</TabsTrigger>
            </TabsList>

            {pendingInvite ? (
              <div className="mt-3 rounded-md border border-border bg-muted/40 p-2 text-xs text-muted-foreground">
                Use the email this invitation was sent for.
              </div>
            ) : null}

            {error ? (
              <div className="mt-3 rounded-md bg-destructive/15 p-2 text-xs text-destructive">{error}</div>
            ) : null}

            <TabsContent value="login" className="space-y-3 pt-3">
              <form onSubmit={(e) => void handleLogin(e)} className="space-y-3">
                <div className="space-y-1">
                  <Label htmlFor="login-email">Email</Label>
                  <Input
                    id="login-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="login-password">Password</Label>
                  <Input
                    id="login-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={busy}>
                  {busy ? 'Signing in…' : 'Sign in'}
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="signup" className="space-y-3 pt-3">
              <form onSubmit={(e) => void handleSignup(e)} className="space-y-3">
                <div className="space-y-1">
                  <Label htmlFor="signup-email">Email</Label>
                  <Input
                    id="signup-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="signup-password">Password</Label>
                  <Input
                    id="signup-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="new-password"
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={busy}>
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
