import { motion } from 'framer-motion'
import { Lightbulb, MessageCircle, ShieldCheck, VenetianMask } from 'lucide-react'
import type {
  DiscussionResults,
  GuessResults,
  LieResults,
  PollContent,
  PollResults,
  QuizContent,
  QuizResults,
  RoundState,
} from '@/data/types'
import { percent } from '@/game/engine'
import { cn } from '@/lib/utils'
import { AnswerOption } from './AnswerOption'
import { PlayerAvatar } from './PlayerAvatar'
import { VotingPanel } from './VotingPanel'

/**
 * Engine-aware reveal of a finished round. Results only exist after the
 * server has revealed the round, so answer keys are never on the client early.
 */
export function ResultReveal({ round, size = 'lg' }: { round: RoundState; size?: 'md' | 'lg' }) {
  const results = round.results
  if (!results) return null
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-4">
      {results.type === 'poll' && <PollReveal round={round} results={results} size={size} />}
      {results.type === 'quiz' && <QuizReveal round={round} results={results} size={size} />}
      {results.type === 'lie' && <LieReveal round={round} results={results} />}
      {(results.type === 'clues' || results.type === 'guess') && <AnswerReveal results={results} />}
      {results.type === 'discussion' && <DiscussionReveal results={results} />}
      {results.explanation && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6 }}
          className="glass flex items-start gap-2 rounded-2xl p-4 text-left text-sm md:text-base"
        >
          <Lightbulb className="mt-0.5 size-5 shrink-0 text-electric" />
          <span>{results.explanation}</span>
        </motion.p>
      )}
    </motion.div>
  )
}

function PollReveal({ round, results, size }: { round: RoundState; results: PollResults; size: 'md' | 'lg' }) {
  const c = round.content as unknown as PollContent
  const winner = results.majority === 'tie' ? null : results.majority === 'a' ? c.option_a : c.option_b
  const minorityPct = results.majority === 'a' ? results.percent.b : results.percent.a
  return (
    <>
      <VotingPanel
        a={{ label: c.option_a, emoji: c.emoji_a }}
        b={{ label: c.option_b, emoji: c.emoji_b }}
        counts={results.counts}
        majority={results.majority}
        selected={round.mine?.choice}
        size={size}
      />
      <p className="text-center text-base text-muted-foreground md:text-lg">
        {results.total === 0
          ? 'No votes on this question.'
          : winner
            ? `The room leans “${winner}” — but ${minorityPct}% stood their ground. Who wants to explain?`
            : "It's a perfect split! Time for a debate."}
      </p>
    </>
  )
}

function QuizReveal({ round, results, size }: { round: RoundState; results: QuizResults; size: 'md' | 'lg' }) {
  const c = round.content as unknown as QuizContent
  const mine = round.mine?.answer?.choice
  return (
    <>
      <div className="grid gap-3 md:grid-cols-2">
        {c.options.map((opt, i) => (
          <AnswerOption
            key={i}
            index={i}
            label={opt}
            compact={size === 'md'}
            count={results.counts[String(i)] ?? 0}
            total={results.total}
            state={i === results.correct ? 'correct' : mine === i ? 'wrong' : 'dimmed'}
          />
        ))}
      </div>
      <p className="text-center text-muted-foreground">
        {results.correct_count} of {results.total} got it right ({percent(results.correct_count, results.total)}%)
      </p>
    </>
  )
}

function LieReveal({ round, results }: { round: RoundState; results: LieResults }) {
  const statements = (round.content as { statements?: string[] }).statements ?? []
  return (
    <>
      {results.author && (
        <motion.div
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 15 }}
          className="flex items-center justify-center gap-3"
        >
          <PlayerAvatar avatar={results.author.avatar} size="lg" />
          <div className="text-left">
            <p className="text-xs font-bold tracking-widest text-muted-foreground uppercase">Written by</p>
            <p className="text-2xl font-black">{results.author.nickname}</p>
          </div>
        </motion.div>
      )}
      <ol className="flex flex-col gap-3">
        {statements.map((s, i) => {
          const isLie = i === results.lie_index
          const votes = results.counts[String(i) as '0' | '1' | '2'] ?? 0
          return (
            <motion.li
              key={i}
              initial={{ rotateX: 90, opacity: 0 }}
              animate={{ rotateX: 0, opacity: 1 }}
              transition={{ delay: 0.25 + i * 0.25, type: 'spring', stiffness: 200, damping: 18 }}
              style={{ transformPerspective: 800 }}
              className={cn(
                'flex items-center gap-3 rounded-2xl p-4 text-left text-lg font-semibold',
                isLie ? 'bg-primary text-primary-foreground' : 'bg-success/12 text-foreground',
                round.mine?.choice === String(i) && 'ring-4 ring-foreground',
              )}
            >
              {isLie ? <VenetianMask className="size-6 shrink-0" /> : <ShieldCheck className="size-6 shrink-0 text-success" />}
              <span className="flex-1">{s}</span>
              <span className="text-sm font-black whitespace-nowrap">
                {isLie ? 'LIE · ' : 'TRUE · '}
                {votes} vote{votes === 1 ? '' : 's'}
              </span>
            </motion.li>
          )
        })}
      </ol>
      <p className="text-center text-muted-foreground">
        {results.total === 0
          ? 'Nobody voted on this one.'
          : `${results.correct_count} spotted the lie · ${results.fooled} ${results.fooled === 1 ? 'was' : 'were'} fooled`}
      </p>
    </>
  )
}

function AnswerReveal({ results }: { results: GuessResults }) {
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <p className="text-xs font-bold tracking-widest text-muted-foreground uppercase">The answer</p>
      <motion.p
        initial={{ scale: 0.4, opacity: 0, rotate: -6 }}
        animate={{ scale: 1, opacity: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 14 }}
        className="text-4xl font-black text-electric md:text-6xl"
      >
        {results.answer}
      </motion.p>
      <p className="text-muted-foreground">
        {results.correct_count} of {results.total} cracked it
      </p>
    </div>
  )
}

function DiscussionReveal({ results }: { results: DiscussionResults }) {
  return (
    <div className="glass flex flex-col items-center gap-3 rounded-3xl p-6 text-center">
      <MessageCircle className="size-8 text-electric" />
      {results.reveal ? (
        <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="text-xl font-bold md:text-2xl">
          {results.reveal}
        </motion.p>
      ) : (
        <p className="text-lg text-muted-foreground">Great conversation! Ready for the next question?</p>
      )}
    </div>
  )
}
