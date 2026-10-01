import { useState } from 'react'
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
}

export function AuthModal({ open, onClose, user, onAuthChange }: Props) {
  const [tab, setTab] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [claimStatus, setClaimStatus] = useState<string | null>(null)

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
    try {
      const res = await claimEndpoints()
      setClaimStatus(`Successfully claimed ${res.claimed} endpoint(s) to your account.`)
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
            {user ? 'Account Profile' : 'Sign In or Register'}
          </DialogTitle>
          <DialogDescription>
            {user
              ? 'Manage your session and claim endpoints created on this device.'
              : 'Create an account to protect private webhooks and manage endpoints across devices.'}
          </DialogDescription>
        </DialogHeader>

        {user ? (
          <div className="space-y-4 pt-2">
            <div className="rounded-lg border border-border bg-card p-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-medium text-foreground">{user.email}</div>
                  <div className="text-xs text-muted-foreground">Joined {new Date(user.created_at).toLocaleDateString()}</div>
                </div>
                <Badge variant={user.role === 'super_admin' ? 'default' : 'secondary'} className="capitalize">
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

            {claimStatus ? (
              <div className="flex items-center gap-2 rounded-md bg-emerald-500/10 p-2 text-xs text-emerald-600 dark:text-emerald-400">
                <CheckCircle2Icon className="size-4 shrink-0" />
                {claimStatus}
              </div>
            ) : null}

            <div className="flex flex-col gap-2 pt-2">
              <Button type="button" variant="outline" size="sm" onClick={handleClaim} disabled={busy}>
                Claim Anonymous Endpoints on this Device
              </Button>
              <Button type="button" variant="destructive" size="sm" onClick={handleLogout} className="gap-2">
                <LogOutIcon className="size-4" /> Sign Out
              </Button>
            </div>
          </div>
        ) : (
          <Tabs value={tab} onValueChange={(v) => setTab(v as 'login' | 'signup')} className="pt-2">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="login">Login</TabsTrigger>
              <TabsTrigger value="signup">Sign Up</TabsTrigger>
            </TabsList>

            {error ? (
              <div className="mt-3 rounded-md bg-destructive/15 p-2 text-xs text-destructive">
                {error}
              </div>
            ) : null}

            <TabsContent value="login">
              <form onSubmit={handleLogin} className="space-y-3 pt-2">
                <div className="space-y-1">
                  <Label htmlFor="login-email">Email</Label>
                  <Input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="dev@example.com"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="login-password">Password</Label>
                  <Input
                    id="login-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </div>
                <Button type="submit" className="w-full" disabled={busy}>
                  {busy ? 'Signing in...' : 'Sign In'}
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="signup">
              <form onSubmit={handleSignup} className="space-y-3 pt-2">
                <div className="space-y-1">
                  <Label htmlFor="signup-email">Email</Label>
                  <Input
                    id="signup-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="dev@example.com"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="signup-password">Password (min 6 characters)</Label>
                  <Input
                    id="signup-password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </div>
                <Button type="submit" className="w-full" disabled={busy}>
                  {busy ? 'Creating account...' : 'Create Account'}
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  )
}
