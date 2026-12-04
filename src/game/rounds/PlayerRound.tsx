import { useState, type FormEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Loader2, MessageCircle, ScanSearch, Send, X } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AnswerOption } from '@/components/AnswerOption'
import { QuestionCard } from '@/components/QuestionCard'
import { VotingPanel } from '@/components/VotingPanel'
import { QuizRushError } from '@/data/errors'
import { submitAnswer, submitVote } from '@/data/player'
import type {
  CluesContent,
  DiscussionContent,
  GameState,
  GuessContent,
  LieContent,
  PlayerCredentials,
  PollContent,
  QuizContent,
  RoundState,
} from '@/data/types'
import { gameQueryKey } from '@/hooks/useLiveGame'

export function pollPrompt(modeId: string, content: PollContent): string {
  return content.prompt ?? (modeId === 'this-or-that' ? 'This or that?' : 'Would you rather…')
}

/** Player-side input for the current round, per engine. */
export function PlayerRound({ state, creds }: { state: GameState; creds: PlayerCredentials }) {
  const round = state.round!
  const engine = state.session.mode.engine
  const queryClient = useQueryClient()
  const key = gameQueryKey('player', state.session.id, creds.playerId)
  const [busy, setBusy] = useState(false)

  const patchMine = (mine: RoundState['mine']) =>
    queryClient.setQueryData<GameState>(key, (old) =>
      old?.round && old.round.id === round.id ? { ...old, round: { ...old.round, mine } } : old,
    )

  const handleError = (err: unknown) => {
    const code = err instanceof QuizRushError ? err.code : 'unknown'
    if (code === 'already_answered' || code === 'round_closed' || code === 'time_up' || code === 'no_attempts_left') {
      void queryClient.invalidateQueries({ queryKey: key })
    }
    toast.error(err instanceof Error ? err.message : 'Could not submit')
  }

  const vote = async (choice: string) => {
    if (busy || round.mine) return
    setBusy(true)
    patchMine({ choice }) // optimistic
    try {
      await submitVote(creds, round.id, choice)
      if (navigator.vibrate) navigator.vibrate(30)
    } catch (err) {
      patchMine(null)
      handleError(err)
    } finally {
      setBusy(false)
      void queryClient.invalidateQueries({ queryKey: key })
    }
  }

  const answerChoice = async (choice: number) => {
    if (busy || round.mine) return
    setBusy(true)
    patchMine({ answer: { choice }, attempts: 1 })
    try {
      await submitAnswer(creds, round.id, { choice })
      if (navigator.vibrate) navigator.vibrate(30)
    } catch (err) {
      patchMine(null)
      handleError(err)
    } finally {
      setBusy(false)
      void queryClient.invalidateQueries({ queryKey: key })
    }
  }

  const guess = async (text: string) => {
    setBusy(true)
    try {
      const res = await submitAnswer(creds, round.id, { guess: text })
      patchMine({
        answer: { guess: text },
        attempts: round.max_attempts - (res.attempts_left ?? 0),
        is_correct: res.correct ?? null,
      })
      if (res.correct) {
        toast.success('Correct! Points land when the round is revealed.')
        if (navigator.vibrate) navigator.vibrate([30, 40, 60])
      } else {
        toast.error(res.attempts_left ? `Not quite — ${res.attempts_left} ${res.attempts_left === 1 ? 'try' : 'tries'} left` : 'Out of guesses!')
      }
    } catch (err) {
      handleError(err)
    } finally {
      setBusy(false)
      void queryClient.invalidateQueries({ queryKey: key })
    }
  }

  if (round.kind === 'discussion') {
    const c = round.content as unknown as DiscussionContent
    return (
      <QuestionCard eyebrow="Discussion" prompt={c.prompt} size="md" visual={<MessageCircle className="mx-auto size-12 text-electric" />}>
        {c.example && <p className="glass rounded-2xl p-4 text-left text-base">{c.example}</p>}
        <p className="mt-4 text-sm font-semibold text-muted-foreground">Talk it over with the room — no answers needed.</p>
      </QuestionCard>
    )
  }

  switch (engine) {
    case 'poll': {
      const c = round.content as unknown as PollContent
      return (
        <div className="flex flex-col gap-4">
          <h2 className="text-center text-2xl font-black">{pollPrompt(state.session.mode.id, c)}</h2>
          <VotingPanel
            a={{ label: c.option_a, emoji: c.emoji_a }}
            b={{ label: c.option_b, emoji: c.emoji_b }}
            selected={round.mine?.choice}
            counts={round.mine ? round.live_counts : undefined}
            onVote={round.mine ? undefined : (c2) => void vote(c2)}
            disabled={busy}
            size="md"
          />
          {round.mine && <LockedIn text="Vote locked in! Watch the room decide…" />}
        </div>
      )
    }
    case 'lie': {
      const c = round.content as unknown as LieContent
      if (round.is_mine) {
        return (
          <QuestionCard eyebrow="These are yours!" prompt="Watch the room try to spot your lie" size="md">
            <ol className="flex flex-col gap-2 text-left">
              {c.statements.map((s, i) => (
                <li key={i} className="glass rounded-2xl p-3 font-semibold">
                  {i + 1}. {s}
                </li>
              ))}
            </ol>
          </QuestionCard>
        )
      }
      return (
        <div className="flex flex-col gap-4">
          <h2 className="flex items-center justify-center gap-2 text-center text-2xl font-black">
            <ScanSearch className="size-7 text-game-amber" aria-hidden /> Which one is the lie?
          </h2>
          <div className="flex flex-col gap-3">
            {c.statements.map((s, i) => (
              <AnswerOption
                key={i}
                index={i}
                label={s}
                compact
                state={round.mine ? (round.mine.choice === String(i) ? 'selected' : 'dimmed') : 'idle'}
                disabled={busy || Boolean(round.mine)}
                onSelect={round.mine ? undefined : () => void vote(String(i))}
              />
            ))}
          </div>
          {round.mine && <LockedIn text="Vote locked in! The truth comes out soon…" />}
        </div>
      )
    }
    case 'quiz': {
      const c = round.content as unknown as QuizContent
      const mine = round.mine?.answer?.choice
      return (
        <div className="flex flex-col gap-4">
          <QuestionCard prompt={c.prompt} visual={c.visual} size="md" />
          <div className="grid gap-3">
            {c.options.map((opt, i) => (
              <AnswerOption
                key={i}
                index={i}
                label={opt}
                compact
                state={mine === undefined ? 'idle' : mine === i ? 'selected' : 'dimmed'}
                disabled={busy || mine !== undefined}
                onSelect={mine === undefined ? () => void answerChoice(i) : undefined}
              />
            ))}
          </div>
          {mine !== undefined && <LockedIn text="Answer locked in! Fingers crossed." />}
        </div>
      )
    }
    case 'clues':
    case 'guess': {
      return <GuessRound state={state} busy={busy} onGuess={guess} />
    }
  }
}

function GuessRound({ state, busy, onGuess }: { state: GameState; busy: boolean; onGuess: (text: string) => Promise<void> }) {
  const round = state.round!
  const [text, setText] = useState('')
  const done = round.mine?.is_correct === true || (round.mine?.attempts ?? 0) >= round.max_attempts
  const attemptsLeft = round.max_attempts - (round.mine?.attempts ?? 0)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const t = text.trim()
    if (!t || busy || done) return
    await onGuess(t)
    setText('')
  }
  const isClues = state.session.mode.engine === 'clues'
  const clues = isClues ? (round.content as unknown as CluesContent) : null
  const emoji = !isClues ? (round.content as unknown as GuessContent) : null

  return (
    <div className="flex flex-col gap-4">
      {clues ? (
        <section className="glass rounded-3xl p-5" aria-live="polite">
          <p className="mb-3 text-center text-xs font-bold tracking-[0.25em] text-muted-foreground uppercase">
            Who am I? {clues.category ? `· ${clues.category}` : ''} · clue {clues.clues.length} of {clues.clue_count ?? clues.clues.length}
          </p>
          <ol className="flex flex-col gap-2">
            <AnimatePresence initial={false}>
              {clues.clues.map((cl, i) => (
                <motion.li
                  key={i}
                  initial={{ opacity: 0, x: -30, scale: 0.9 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 22 }}
                  className="rounded-2xl bg-overlay/[0.06] p-3 text-base font-semibold"
                >
                  <span className="mr-2 text-electric">#{i + 1}</span>
                  {cl}
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>
        </section>
      ) : (
        <QuestionCard
          eyebrow={emoji?.category ?? 'Guess the emoji'}
          prompt={<span className="text-6xl tracking-widest md:text-7xl">{emoji?.emojis}</span>}
          size="md"
        >
          {emoji?.hint && <p className="text-sm text-muted-foreground">Hint: {emoji.hint}</p>}
        </QuestionCard>
      )}

      {round.mine?.is_correct ? (
        <motion.div
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="flex items-center justify-center gap-2 rounded-2xl bg-success/20 p-4 text-lg font-bold text-success"
        >
          <Check className="size-6" /> “{round.mine.answer?.guess}” is right!
        </motion.div>
      ) : done ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl bg-overlay/5 p-4 font-semibold text-muted-foreground">
          <X className="size-5" /> Out of guesses — the answer is revealed soon
        </div>
      ) : (
        <form onSubmit={submit} className="flex gap-2">
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={80}
            placeholder={isClues ? 'Who am I?' : 'Your guess'}
            aria-label="Your guess"
            className="h-14 text-lg font-semibold"
            autoComplete="off"
          />
          <Button type="submit" disabled={busy || !text.trim()} className="bg-brand-gradient h-14 px-5 text-white" aria-label="Submit guess">
            {busy ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
          </Button>
        </form>
      )}
      {!done && (
        <p className="text-center text-sm text-muted-foreground">
          {attemptsLeft} {attemptsLeft === 1 ? 'guess' : 'guesses'} left
          {round.mine?.answer?.guess && round.mine.is_correct === false ? ` · “${round.mine.answer.guess}” wasn't it` : ''}
        </p>
      )}
    </div>
  )
}

function LockedIn({ text }: { text: string }) {
  return (
    <motion.p
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-center justify-center gap-2 text-center font-semibold text-muted-foreground"
    >
      <Check className="size-5 text-success" /> {text}
    </motion.p>
  )
}
