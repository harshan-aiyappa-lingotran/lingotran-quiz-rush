import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { settle } from '@/lib/motion'
import { ArrowLeft, ArrowRight, Dices, Gamepad2, Loader2, Rocket, RotateCcw } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PlayerAvatar } from '@/components/PlayerAvatar'
import { PublicLayout } from '@/layouts/PublicLayout'
import { joinSession, lookupPin, normalizePin } from '@/data/player'
import { loadCredentials, loadLastProfile, saveCredentials } from '@/data/playerStorage'
import type { PinLookup } from '@/data/types'
import { AVATARS, randomAvatarId } from '@/game/avatars'
import { isValidPin, validateNickname } from '@/game/validation'
import { cn } from '@/lib/utils'
import { usePageTitle } from '@/hooks/usePageTitle'

type Found = NonNullable<PinLookup['session']>

const FUN_NAMES = ['Quiz Wiz', 'Ice Breaker', 'Brainstorm', 'Captain Clue', 'Turbo Owl', 'Trivia Titan', 'Witty Fox', 'Rush Hour']

export default function JoinPage() {
  usePageTitle('Join a game')
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const last = useMemo(() => loadLastProfile(), [])
  const [pin, setPin] = useState(normalizePin(params.get('pin') ?? ''))
  const [found, setFound] = useState<Found | null>(null)
  const [nickname, setNickname] = useState(last?.nickname ?? '')
  const [avatar, setAvatar] = useState(last?.avatar ?? randomAvatarId())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const nick = validateNickname(nickname)
  const existing = found ? loadCredentials(found.id) : null

  const lookup = async (value: string) => {
    setError(null)
    if (!isValidPin(value)) {
      setError('PINs are 6 characters — letters and numbers.')
      return
    }
    setBusy(true)
    try {
      const session = await lookupPin(value)
      if (!session.joinable) {
        setError('This game is not accepting new players right now.')
        return
      }
      setFound(session)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not find that game')
    } finally {
      setBusy(false)
    }
  }

  // Auto-lookup when arriving from a QR code / link.
  useEffect(() => {
    const initial = normalizePin(params.get('pin') ?? '')
    if (initial.length === 6) void lookup(initial)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const submitPin = (e: FormEvent) => {
    e.preventDefault()
    void lookup(pin)
  }

  const join = async (e: FormEvent) => {
    e.preventDefault()
    if (!found || !nick.ok) return
    setBusy(true)
    setError(null)
    try {
      const creds = await joinSession(pin, nick.value, avatar)
      saveCredentials(creds)
      toast.success(`You're in, ${creds.nickname}!`)
      navigate(`/lobby/${creds.sessionId}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join')
    } finally {
      setBusy(false)
    }
  }

  return (
    <PublicLayout minimal className="items-center justify-center py-8">
      <motion.div layout className="glass w-full max-w-md rounded-[2rem] p-6 md:p-8" transition={{ type: 'spring', stiffness: 260, damping: 28 }}>
        <AnimatePresence mode="wait">
          {!found ? (
            <motion.form
              key="pin"
              onSubmit={submitPin}
              initial={{ opacity: 0, x: -30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -30 }}
              className="flex flex-col gap-5 text-center"
            >
              <motion.div
                animate={{ rotate: [0, -10, 10, 0] }}
                transition={settle(3, { repeatDelay: 2 })}
                className="bg-primary mx-auto grid size-20 place-items-center rounded-3xl text-primary-foreground"
                aria-hidden
              >
                <Gamepad2 className="size-10" />
              </motion.div>
              <div>
                <h1 className="text-3xl font-black">Join a game</h1>
                <p className="mt-1 text-muted-foreground">Enter the PIN on the host's screen</p>
              </div>
              <Input
                value={pin}
                onChange={(e) => {
                  setPin(normalizePin(e.target.value))
                  setError(null)
                }}
                placeholder="PIN"
                aria-label="Game PIN"
                autoFocus
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                className="h-16 text-center font-mono text-3xl font-black tracking-[0.4em] uppercase"
              />
              {error && (
                <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="text-sm text-destructive" role="alert">
                  {error}
                </motion.p>
              )}
              <Button type="submit" size="lg" disabled={busy || pin.length < 6} className="h-14 text-lg">
                {busy ? <Loader2 className="size-5 animate-spin" /> : <ArrowRight className="size-5" />} Enter
              </Button>
            </motion.form>
          ) : (
            <motion.form
              key="profile"
              onSubmit={join}
              initial={{ opacity: 0, x: 30 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 30 }}
              className="flex flex-col gap-5"
            >
              <button
                type="button"
                onClick={() => setFound(null)}
                className="flex w-fit items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="size-4" /> Change PIN
              </button>
              <div className="text-center">
                <p className="text-xs font-bold tracking-[0.25em] text-electric uppercase">{found.mode.name}</p>
                <h1 className="mt-1 text-2xl font-black">{found.title}</h1>
                <p className="text-sm text-muted-foreground">
                  {found.player_count} player{found.player_count === 1 ? '' : 's'} in the room
                </p>
              </div>

              {existing && (
                <Button type="button" variant="secondary" onClick={() => navigate(`/lobby/${found.id}`)} className="h-12">
                  <RotateCcw className="size-4" /> Rejoin as {existing.nickname}
                </Button>
              )}

              <div className="flex flex-col items-center gap-3">
                <motion.div key={avatar} initial={{ scale: 0.5, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 14 }}>
                  <PlayerAvatar avatar={avatar} size="xl" />
                </motion.div>
                <div className="flex w-full items-center gap-2">
                  <Input
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    maxLength={24}
                    placeholder="Your nickname"
                    aria-label="Nickname"
                    autoComplete="nickname"
                    aria-invalid={nickname.length > 0 && !nick.ok}
                    className="h-12 text-center text-lg font-bold"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    className="size-12 shrink-0"
                    aria-label="Random nickname"
                    onClick={() => setNickname(`${FUN_NAMES[Math.floor(Math.random() * FUN_NAMES.length)]} ${Math.floor(Math.random() * 90 + 10)}`)}
                  >
                    <Dices className="size-5" />
                  </Button>
                </div>
                {nickname.length > 0 && !nick.ok && <p className="text-xs text-destructive">{nick.error}</p>}
              </div>

              <fieldset>
                <legend className="mb-2 text-sm font-semibold">Pick your avatar</legend>
                <div className="grid grid-cols-5 gap-2" role="radiogroup">
                  {AVATARS.map((a) => (
                    <motion.button
                      key={a.id}
                      type="button"
                      role="radio"
                      aria-checked={avatar === a.id}
                      aria-label={a.label}
                      onClick={() => setAvatar(a.id)}
                      whileHover={{ scale: 1.12 }}
                      whileTap={{ scale: 0.9 }}
                      className={cn('grid place-items-center rounded-2xl p-1 transition-colors', avatar === a.id ? 'bg-electric/25 ring-2 ring-electric' : 'hover:bg-overlay/5')}
                    >
                      <PlayerAvatar avatar={a.id} size="sm" />
                    </motion.button>
                  ))}
                </div>
              </fieldset>

              {error && (
                <p className="text-center text-sm text-destructive" role="alert">
                  {error}
                </p>
              )}
              <Button type="submit" size="lg" disabled={busy || !nick.ok} className="h-14 text-lg">
                {busy ? <Loader2 className="size-5 animate-spin" /> : <Rocket className="size-5" />} Let's play!
              </Button>
            </motion.form>
          )}
        </AnimatePresence>
      </motion.div>
    </PublicLayout>
  )
}
