import { useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { settle } from '@/lib/motion'
import { ArrowLeftRight, KeyRound, Loader2, Mail, Scale, SmilePlus, User, UserSearch, VenetianMask, Zap } from 'lucide-react'
import { Navigate, useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { BrandLogo, QuizRushMark } from '@/components/BrandLogo'
import { sendPasswordReset, signInWithPassword, signUpWithPassword } from '@/data/auth'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/lib/utils'
import { usePageTitle } from '@/hooks/usePageTitle'

type Mode = 'signin' | 'signup' | 'reset'

export default function LoginPage() {
  usePageTitle('Host sign in')
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { user, loading } = useAuth()
  const [mode, setMode] = useState<Mode>(params.get('mode') === 'signup' ? 'signup' : 'signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const next = params.get('next')?.startsWith('/') ? params.get('next')! : '/dashboard'

  if (!loading && user) return <Navigate to={next} replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      if (mode === 'signin') {
        await signInWithPassword(email.trim(), password)
        navigate(next, { replace: true })
      } else if (mode === 'signup') {
        if (password.length < 8) throw new Error('Use at least 8 characters for your password.')
        const res = await signUpWithPassword(email.trim(), password, name.trim() || email.split('@')[0]!)
        if (res.session) {
          toast.success('Welcome to QuizRush!')
          navigate(next, { replace: true })
        } else {
          toast.success('Check your inbox to confirm your email, then sign in.')
          setMode('signin')
        }
      } else {
        await sendPasswordReset(email.trim())
        toast.success('If that email has an account, a reset link is on its way.')
        setMode('signin')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-dvh grid-cols-1 lg:grid-cols-2">
      {/* Brand panel */}
      <div className="relative hidden overflow-hidden bg-lingotran-700 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <BrandLogo tone="dark" />
        <div className="relative z-10">
          <motion.h1
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-5xl leading-tight font-black"
          >
            Host games your
            <br />
            room will remember.
          </motion.h1>
          <p className="mt-4 max-w-md text-lg text-white/85">
            Create sessions, share a PIN and watch the room light up. Players join instantly — no accounts needed.
          </p>
        </div>
        {[VenetianMask, Zap, Scale, UserSearch, SmilePlus, ArrowLeftRight].map((Icon, i) => (
          <motion.span
            key={i}
            className="absolute text-white opacity-25"
            style={{ top: `${15 + ((i * 13) % 60)}%`, right: `${8 + ((i * 17) % 40)}%` }}
            animate={{ y: [0, -18, 0], rotate: [0, i % 2 ? 12 : -12, 0] }}
            transition={settle(4 + (i % 2), { ease: 'easeInOut' })}
            aria-hidden
          >
            <Icon className="size-12" strokeWidth={1.75} />
          </motion.span>
        ))}
      </div>

      {/* Form */}
      <div className="flex flex-col items-center justify-center gap-8 p-6">
        <div className="lg:hidden">
          <QuizRushMark size="lg" />
        </div>
        <motion.div
          layout
          className="glass w-full max-w-md rounded-3xl p-6 md:p-8"
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        >
          {mode !== 'reset' && (
            <div className="mb-6 grid grid-cols-2 rounded-2xl bg-overlay/5 p-1" role="tablist">
              {(['signin', 'signup'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => {
                    setMode(m)
                    setError(null)
                  }}
                  className={cn('relative rounded-xl py-2 text-sm font-bold', mode === m ? 'text-white' : 'text-muted-foreground')}
                >
                  {mode === m && (
                    <motion.span layoutId="auth-tab" className="bg-primary absolute inset-0 rounded-xl" />
                  )}
                  <span className="relative">{m === 'signin' ? 'Sign in' : 'Create account'}</span>
                </button>
              ))}
            </div>
          )}
          <h2 className="text-2xl font-black">
            {mode === 'signin' ? 'Welcome back, host' : mode === 'signup' ? 'Become a QuizRush host' : 'Reset your password'}
          </h2>
          <p className="mt-1 mb-6 text-sm text-muted-foreground">
            {mode === 'reset'
              ? "We'll email you a secure link."
              : 'Hosts sign in to create games. Players never need an account.'}
          </p>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <AnimatePresence initial={false}>
              {mode === 'signup' && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="flex flex-col gap-2 overflow-hidden"
                >
                  <Label htmlFor="name">Your name</Label>
                  <div className="relative">
                    <User className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="h-11 pl-9" placeholder="Priya Sharma" />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <div className="flex flex-col gap-2">
              <Label htmlFor="email">Email</Label>
              <div className="relative">
                <Mail className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-11 pl-9"
                  placeholder="you@company.com"
                />
              </div>
            </div>
            {mode !== 'reset' && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Password</Label>
                  {mode === 'signin' && (
                    <button type="button" onClick={() => setMode('reset')} className="text-xs font-semibold text-electric hover:underline">
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <KeyRound className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="password"
                    type="password"
                    required
                    minLength={mode === 'signup' ? 8 : undefined}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-11 pl-9"
                    placeholder={mode === 'signup' ? 'At least 8 characters' : '••••••••'}
                  />
                </div>
              </div>
            )}
            {error && (
              <motion.p initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} className="text-sm text-destructive" role="alert">
                {error}
              </motion.p>
            )}
            <Button type="submit" size="lg" disabled={busy} className="h-12 text-base">
              {busy && <Loader2 className="size-4 animate-spin" />}
              {mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create host account' : 'Send reset link'}
            </Button>
            {mode === 'reset' && (
              <Button type="button" variant="ghost" onClick={() => setMode('signin')}>
                Back to sign in
              </Button>
            )}
          </form>
        </motion.div>
        <p className="text-sm text-muted-foreground">
          Joining a game?{' '}
          <a href="/join" className="font-semibold text-electric hover:underline">
            Enter a PIN instead
          </a>
        </p>
      </div>
    </div>
  )
}
