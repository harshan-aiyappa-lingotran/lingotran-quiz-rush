import { useState, type FormEvent } from 'react'
import { motion } from 'framer-motion'
import { Check, Loader2, Pencil, VenetianMask } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { submitStatements } from '@/data/player'
import type { GameState, PlayerCredentials } from '@/data/types'
import { gameQueryKey } from '@/hooks/useLiveGame'
import { validateStatements } from '@/game/validation'
import { cn } from '@/lib/utils'

const PLACEHOLDERS = ['I have visited 12 countries', 'I can speak three languages', 'I once met a famous chef']

/** Two Truths and a Lie: write three statements and privately mark the lie. */
export function SubmissionForm({ state, creds }: { state: GameState; creds: PlayerCredentials }) {
  const existing = state.me?.submission
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(!existing)
  const [statements, setStatements] = useState<string[]>(existing?.statements ?? ['', '', ''])
  const [lie, setLie] = useState<number | null>(existing?.lie_index ?? null)
  const [busy, setBusy] = useState(false)
  const error = validateStatements(statements)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (error || lie === null) return
    setBusy(true)
    try {
      await submitStatements(creds, statements.map((s) => s.trim()), lie)
      toast.success('Locked in! Your lie is safe with us.')
      setEditing(false)
      void queryClient.invalidateQueries({ queryKey: gameQueryKey('player', state.session.id, creds.playerId) })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not submit')
    } finally {
      setBusy(false)
    }
  }

  if (!editing && existing) {
    return (
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="glass flex flex-col gap-4 rounded-3xl p-5 text-center">
        <div className="mx-auto grid size-14 place-items-center rounded-full bg-success/20 text-success">
          <Check className="size-7" />
        </div>
        <h2 className="text-xl font-black">Statements submitted!</h2>
        <ol className="flex flex-col gap-2 text-left">
          {existing.statements.map((s, i) => (
            <li key={i} className={cn('rounded-2xl p-3 font-semibold', i === existing.lie_index ? 'bg-primary/12 ring-1 ring-primary/40 dark:bg-primary/25' : 'bg-overlay/5')}>
              {s} {i === existing.lie_index && <span className="ml-1 text-xs font-black text-electric">(your lie — only you see this)</span>}
            </li>
          ))}
        </ol>
        <Button variant="secondary" onClick={() => setEditing(true)}>
          <Pencil className="size-4" /> Edit before time runs out
        </Button>
      </motion.div>
    )
  }

  return (
    <form onSubmit={submit} className="glass flex flex-col gap-4 rounded-3xl p-5">
      <div className="text-center">
        <VenetianMask className="mx-auto size-10 text-electric" />
        <h2 className="mt-2 text-xl font-black">Two truths and a lie</h2>
        <p className="text-sm text-muted-foreground">Write three things about you. Tap the mask on the one that's a lie.</p>
      </div>
      {statements.map((s, i) => (
        <div key={i} className="flex items-start gap-2">
          <Textarea
            value={s}
            onChange={(e) => setStatements((prev) => prev.map((p, j) => (j === i ? e.target.value : p)))}
            maxLength={160}
            rows={2}
            placeholder={PLACEHOLDERS[i]}
            aria-label={`Statement ${i + 1}`}
            className="min-h-16 resize-none text-base"
          />
          <motion.button
            type="button"
            whileTap={{ scale: 0.85 }}
            onClick={() => setLie(i)}
            aria-pressed={lie === i}
            aria-label={`Mark statement ${i + 1} as the lie`}
            className={cn(
              'grid size-14 shrink-0 place-items-center rounded-2xl text-2xl transition-colors',
              lie === i ? 'bg-primary text-primary-foreground' : 'bg-overlay/5 hover:bg-overlay/10',
            )}
          >
            {lie === i ? <VenetianMask className="size-6" aria-hidden /> : <Check className="size-6 text-success" aria-hidden />}
          </motion.button>
        </div>
      ))}
      <p className="text-center text-xs text-muted-foreground">
        {lie === null ? (
          <span className="inline-flex items-center gap-1">
            Tap the <Check className="size-3.5 text-success" aria-label="check" /> next to a statement to mark it as your lie
          </span>
        ) : (
          `Statement ${lie + 1} is your lie — nobody else can see this`
        )}
      </p>
      {statements.every((s) => s.trim()) && error && <p className="text-center text-sm text-destructive">{error}</p>}
      <Button type="submit" size="lg" disabled={busy || Boolean(error) || lie === null} className="h-13 text-base">
        {busy ? <Loader2 className="size-5 animate-spin" /> : <Check className="size-5" />} Submit statements
      </Button>
    </form>
  )
}
