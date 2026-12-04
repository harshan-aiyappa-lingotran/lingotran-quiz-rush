import { AnimatePresence, motion } from 'framer-motion'
import { settle } from '@/lib/motion'
import { MessageCircle } from 'lucide-react'
import { AnswerOption } from '@/components/AnswerOption'
import { QuestionCard } from '@/components/QuestionCard'
import { VotingPanel } from '@/components/VotingPanel'
import type { CluesContent, DiscussionContent, GameState, GuessContent, LieContent, PollContent, QuizContent } from '@/data/types'
import { pollPrompt } from './PlayerRound'

/** Presenter (big screen) view of the live round, per engine. Never shows answers. */
/** `promptOnly`: on the reveal screen, show just the question; ResultReveal shows the options with counts. */
export function HostRound({ state, promptOnly = false }: { state: GameState; promptOnly?: boolean }) {
  const round = state.round!
  const s = state.session
  const engine = s.mode.engine

  if (round.kind === 'discussion') {
    const c = round.content as unknown as DiscussionContent
    return (
      <QuestionCard
        eyebrow="Discussion time"
        roundIndex={round.index}
        roundCount={s.round_count}
        prompt={c.prompt}
        visual={<MessageCircle className="mx-auto size-14 text-electric" />}
        size="lg"
      >
        {c.example && <p className="glass mx-auto max-w-3xl rounded-2xl p-5 text-lg md:text-xl">{c.example}</p>}
      </QuestionCard>
    )
  }

  switch (engine) {
    case 'poll': {
      const c = round.content as unknown as PollContent
      return (
        <div className="flex flex-col gap-6">
          <h2 className="text-center text-3xl font-black md:text-5xl">{pollPrompt(s.mode.id, c)}</h2>
          <VotingPanel
            a={{ label: c.option_a, emoji: c.emoji_a }}
            b={{ label: c.option_b, emoji: c.emoji_b }}
            counts={s.settings.live_results ? round.live_counts : undefined}
          />
        </div>
      )
    }
    case 'lie': {
      const c = round.content as unknown as LieContent
      if (promptOnly) return null
      return (
        <QuestionCard eyebrow="Two truths and a lie" roundIndex={round.index} roundCount={s.round_count} prompt="Which one is the lie?" size="lg">
          <ol className="mx-auto flex max-w-3xl flex-col gap-3 text-left">
            {c.statements.map((st, i) => (
              <li key={i}>
                <AnswerOption index={i} label={st} />
              </li>
            ))}
          </ol>
          {s.settings.use_player_submissions && <p className="mt-4 text-muted-foreground">Written by someone in this room…</p>}
        </QuestionCard>
      )
    }
    case 'quiz': {
      const c = round.content as unknown as QuizContent
      return (
        <div className="flex flex-col gap-5">
          <QuestionCard roundIndex={round.index} roundCount={s.round_count} prompt={c.prompt} visual={c.visual} size="xl" />
          {!promptOnly && (
            <div className="grid gap-3 md:grid-cols-2">
              {c.options.map((opt, i) => (
                <AnswerOption key={i} index={i} label={opt} />
              ))}
            </div>
          )}
        </div>
      )
    }
    case 'clues': {
      const c = round.content as unknown as CluesContent
      return (
        <QuestionCard
          eyebrow={`Who am I?${c.category ? ` · ${c.category}` : ''}`}
          roundIndex={round.index}
          roundCount={s.round_count}
          prompt={`Clue ${c.clues.length} of ${c.clue_count ?? c.clues.length}`}
          size="md"
        >
          <ol className="mx-auto flex max-w-3xl flex-col gap-3 text-left">
            <AnimatePresence initial={false}>
              {c.clues.map((cl, i) => (
                <motion.li
                  key={i}
                  initial={{ opacity: 0, x: -40, rotateY: -30 }}
                  animate={{ opacity: 1, x: 0, rotateY: 0 }}
                  transition={{ type: 'spring', stiffness: 220, damping: 20 }}
                  className="rounded-2xl bg-overlay/[0.06] p-4 text-xl font-semibold md:text-2xl"
                >
                  <span className="mr-3 text-electric">#{i + 1}</span>
                  {cl}
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>
        </QuestionCard>
      )
    }
    case 'guess': {
      const c = round.content as unknown as GuessContent
      return (
        <QuestionCard
          eyebrow={c.category ?? 'Guess the emoji'}
          roundIndex={round.index}
          roundCount={s.round_count}
          prompt={
            <motion.span
              className="inline-block text-7xl tracking-[0.15em] md:text-9xl"
              animate={{ scale: [1, 1.06, 1] }}
              transition={settle(2.5)}
            >
              {c.emojis}
            </motion.span>
          }
        >
          {c.hint && <p className="text-xl text-muted-foreground">Hint: {c.hint}</p>}
        </QuestionCard>
      )
    }
  }
}

/** Short private summary of the answer key for the host's own device. */
export function describeAnswer(state: GameState): string | null {
  const r = state.round
  const key = r?.answer_key
  if (!r || !key) return null
  if (r.kind === 'discussion') return key.reveal ?? null
  switch (state.session.mode.engine) {
    case 'quiz': {
      const options = (r.content as unknown as QuizContent).options
      return key.correct !== undefined ? `${'ABCD'[key.correct]} — ${options[key.correct]}` : null
    }
    case 'lie':
      return key.lie_index !== undefined ? `Statement ${key.lie_index + 1} is the lie` : null
    case 'clues':
    case 'guess':
      return key.answer ?? null
    default:
      return null
  }
}
