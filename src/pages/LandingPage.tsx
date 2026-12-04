import { useState, type FormEvent } from 'react'
import { motion, useScroll, useTransform } from 'framer-motion'
import { settle } from '@/lib/motion'
import {
  ArrowRight,
  Briefcase,
  CalendarDays,
  Earth,
  Flame,
  GraduationCap,
  Handshake,
  Mic,
  PartyPopper,
  Presentation,
  QrCode,
  School,
  Smartphone,
  Snowflake,
  Sparkles,
  Users,
  VenetianMask,
  Wrench,
  Zap,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { GameCard } from '@/components/GameCard'
import { PlayerAvatar } from '@/components/PlayerAvatar'
import { PublicLayout } from '@/layouts/PublicLayout'
import { normalizePin } from '@/data/player'
import { BUILT_IN_MODES } from '@/game/modes'
import { usePageTitle } from '@/hooks/usePageTitle'

const STEPS = [
  { icon: Presentation, title: 'Host picks a game', text: 'Choose a mode and a ready-made pack — or write your own questions.' },
  { icon: QrCode, title: 'Players scan & join', text: 'A 6-character PIN or QR code. No app, no account, just a nickname.' },
  { icon: PartyPopper, title: 'Play, laugh, connect', text: 'Live votes, reveals and leaderboards keep everyone in the moment.' },
]

const FACTS = [
  { icon: Smartphone, t: 'No downloads', d: 'Works in any mobile browser.' },
  { icon: Users, t: 'Up to 200 players', d: 'Real-time sync for the whole room.' },
  { icon: Sparkles, t: 'Not a test', d: 'Built for fun and connection, not grades.' },
]

/** Bento spans for the six modes (index → classes); phones are always one column. */
const MODE_SPANS = [
  'sm:col-span-2 lg:col-span-3 lg:row-span-2',
  'lg:col-span-3',
  'lg:col-span-3',
  'lg:col-span-2',
  'lg:col-span-2',
  'sm:col-span-2 lg:col-span-2',
]

const AUDIENCES = [
  { icon: Briefcase, label: 'Corporate teams' },
  { icon: School, label: 'Classrooms' },
  { icon: GraduationCap, label: 'Teachers & trainers' },
  { icon: Wrench, label: 'Workshops' },
  { icon: Mic, label: 'Conferences & events' },
  { icon: Handshake, label: 'Communities' },
]

export default function LandingPage() {
  usePageTitle(null)
  const navigate = useNavigate()
  const [pin, setPin] = useState('')
  const { scrollY } = useScroll()
  const phoneY = useTransform(scrollY, [0, 600], [0, -80])

  const quickJoin = (e: FormEvent) => {
    e.preventDefault()
    const p = normalizePin(pin)
    navigate(p ? `/join?pin=${p}` : '/join')
  }

  return (
    <PublicLayout className="gap-28 pb-10">
      {/* HERO */}
      <section className="grid grid-cols-1 items-center gap-12 pt-6 md:pt-14 lg:grid-cols-[1.15fr_1fr]">
        <div className="flex flex-col gap-7">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-start gap-4"
          >
            {/* The header already carries the Lingotran | QuizRush lockup; don't repeat it here. */}
            <span className="glass inline-flex w-fit items-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold">
              A new social game experience from Lingotran
            </span>
          </motion.div>
          <h1 className="text-[2.5rem] leading-[0.95] font-black break-words min-[360px]:text-5xl md:text-7xl">
            {['Break the Ice.', 'Spark Connections.', 'Have Fun.'].map((line, i) => (
              <motion.span
                key={line}
                className={i === 2 ? 'text-electric block' : 'block'}
                initial={{ opacity: 0, y: 40, rotateX: -50 }}
                animate={{ opacity: 1, y: 0, rotateX: 0 }}
                transition={{ delay: 0.1 + i * 0.15, type: 'spring', stiffness: 160, damping: 18 }}
              >
                {line}
              </motion.span>
            ))}
          </h1>
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.6 }}
            className="max-w-xl text-lg text-muted-foreground md:text-xl"
          >
            QuizRush turns any room into a game show. Real-time votes, quick-fire quizzes and party classics that get
            people talking, laughing and connecting — on any phone, in seconds.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.75 }}
            className="flex flex-col gap-3 sm:flex-row"
          >
            <form onSubmit={quickJoin} className="glass flex items-center gap-2 rounded-2xl p-1.5">
              <Input
                value={pin}
                onChange={(e) => setPin(normalizePin(e.target.value))}
                placeholder="Game PIN"
                aria-label="Game PIN"
                inputMode="text"
                autoCapitalize="characters"
                className="h-12 w-40 border-0 bg-transparent font-mono text-xl font-black tracking-[0.3em] uppercase placeholder:tracking-normal placeholder:font-sans placeholder:text-base placeholder:font-medium"
              />
              <Button type="submit" size="lg" className="h-12 px-6 text-base">
                Join <ArrowRight className="size-4" />
              </Button>
            </form>
            <Button asChild size="lg" variant="secondary" className="h-[3.75rem] px-6 text-base">
              <Link to="/games">
                <Zap className="size-4" /> Host a game
              </Link>
            </Button>
          </motion.div>
        </div>

        {/* Animated phone */}
        <motion.div style={{ y: phoneY }} className="relative mx-auto w-full max-w-sm">
          <motion.div
            initial={{ opacity: 0, y: 60, rotate: 6 }}
            animate={{ opacity: 1, y: 0, rotate: -3 }}
            transition={{ delay: 0.3, type: 'spring', stiffness: 90, damping: 16 }}
            className="bento-card relative rounded-[2.5rem] p-4"
          >
            <div className="mx-auto mb-4 h-1.5 w-16 rounded-full bg-overlay/20" />
            <p className="text-center text-xs font-bold tracking-[0.25em] text-muted-foreground uppercase">Would you rather…</p>
            <div className="mt-4 grid gap-3">
              {[
                { label: 'Work from anywhere', icon: Earth, pct: 64, c: 'bg-lingotran-600 dark:bg-lingotran-500' },
                { label: 'Four-day week', icon: CalendarDays, pct: 36, c: 'bg-lingotran-800 dark:bg-lingotran-700' },
              ].map((o, i) => (
                <div key={o.label} className={`relative overflow-hidden rounded-2xl ${o.c} p-4 text-white`}>
                  <motion.div
                    className="absolute inset-y-0 left-0 bg-navy-950/25"
                    initial={{ width: 0 }}
                    animate={{ width: `${o.pct}%` }}
                    transition={{ delay: 1.2 + i * 0.2, duration: 1.2, ease: 'easeOut' }}
                  />
                  <div className="relative flex items-center justify-between">
                    <span className="flex items-center gap-2 font-bold">
                      <o.icon className="size-6" aria-hidden /> {o.label}
                    </span>
                    <span className="text-xl font-black tabular-nums">{o.pct}%</span>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-5 flex -space-x-2">
              {['fox', 'owl', 'panda', 'unicorn', 'robot', 'tiger'].map((a, i) => (
                <motion.span key={a} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 1.6 + i * 0.08 }}>
                  <PlayerAvatar avatar={a} size="sm" className="ring-navy-900" />
                </motion.span>
              ))}
              <span className="ml-4 self-center text-xs font-semibold text-muted-foreground">+24 playing</span>
            </div>
          </motion.div>
          {/* floating chips */}
          <motion.div
            className="glass absolute -top-4 -left-6 rounded-2xl px-3 py-2 text-sm font-bold"
            animate={{ y: [0, -10, 0] }}
            transition={settle(4)}
          >
            <span className="flex items-center gap-1.5">
              <Flame className="size-4 text-electric" aria-hidden /> <span className="tabular-nums">+150 pts</span>
            </span>
          </motion.div>
          <motion.div
            className="glass absolute -right-4 bottom-10 rounded-2xl px-3 py-2 text-sm font-bold"
            animate={{ y: [0, 12, 0] }}
            transition={settle(5)}
          >
            <span className="flex items-center gap-1.5">
              <VenetianMask className="size-4 text-electric" aria-hidden /> Lie spotted!
            </span>
          </motion.div>
        </motion.div>
      </section>

      {/* GAME MODES */}
      <section className="flex flex-col gap-8" aria-labelledby="modes-heading">
        <div className="flex flex-col gap-2 text-center">
          <p className="text-sm font-bold tracking-[0.25em] text-electric uppercase">Six ways to play</p>
          <h2 id="modes-heading" className="text-3xl font-black md:text-5xl">
            Games people actually <span className="text-electric">want</span> to play
          </h2>
        </div>
        {/* Bento: one featured mode, two stacked beside it, three across the bottom */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {BUILT_IN_MODES.map((m, i) => (
            <GameCard
              key={m.id}
              mode={m}
              index={i}
              to={`/games/${m.id}`}
              featured={i === 0}
              className={MODE_SPANS[i]}
            />
          ))}
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="flex flex-col gap-8" aria-labelledby="how-heading">
        <div className="text-center">
          <p className="text-sm font-bold tracking-[0.25em] text-electric uppercase">How it works</p>
          <h2 id="how-heading" className="mt-2 text-3xl font-black md:text-5xl">
            From zero to party in 60 seconds
          </h2>
        </div>
        <ol className="grid gap-5 md:grid-cols-3">
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <motion.li
              key={title}
              initial={{ opacity: 0.4, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.05, duration: 0.25, ease: 'easeOut' }}
              className="bento-card relative flex flex-col gap-3 rounded-3xl p-6"
            >
              <span className="absolute top-4 right-6 text-6xl font-black text-overlay/10 tabular-nums" aria-hidden>
                {i + 1}
              </span>
              <span className="grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground">
                <Icon className="size-6" />
              </span>
              <h3 className="text-xl font-extrabold">{title}</h3>
              <p className="text-muted-foreground">{text}</p>
            </motion.li>
          ))}
        </ol>
      </section>

      {/* AUDIENCES */}
      <section className="flex flex-col gap-8" aria-labelledby="rooms-heading">
        <h2 id="rooms-heading" className="text-center text-2xl font-black md:text-4xl">
          Made for every room
        </h2>
        {/* Bento: audiences (wide) · 200 players (tall, brand) · two small facts */}
        <div className="grid grid-flow-row-dense grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="bento-card flex flex-col justify-center gap-4 rounded-3xl p-6 sm:col-span-2 lg:col-span-4">
            <div className="flex flex-wrap gap-2.5">
              {AUDIENCES.map((a, i) => (
                <motion.span
                  key={a.label}
                  initial={{ opacity: 0.4, scale: 0.92 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  whileHover={{ scale: 1.05 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.03, duration: 0.25 }}
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-4 py-2 text-sm font-semibold md:text-base"
                >
                  <a.icon className="size-5 text-electric" aria-hidden />
                  {a.label}
                </motion.span>
              ))}
            </div>
          </div>
          {FACTS.map(({ icon: Icon, t, d }, i) =>
            i === 1 ? (
              <div
                key={t}
                className="flex flex-col justify-between gap-6 rounded-3xl bg-lingotran-700 p-6 text-white sm:col-span-2 lg:col-span-2 lg:row-span-2 lg:row-start-1 lg:col-start-5"
              >
                <span className="grid size-12 place-items-center rounded-2xl bg-white/15">
                  <Icon className="size-6" aria-hidden />
                </span>
                <div>
                  <p className="text-6xl font-black tabular-nums md:text-7xl">200</p>
                  <p className="mt-2 text-xl font-extrabold">{t}</p>
                  <p className="mt-1 text-white/85">{d}</p>
                </div>
              </div>
            ) : (
              <div key={t} className="bento-card flex items-start gap-3 rounded-3xl p-6 lg:col-span-2">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-electric dark:bg-primary/20">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div>
                  <p className="font-bold">{t}</p>
                  <p className="text-sm text-muted-foreground">{d}</p>
                </div>
              </div>
            ),
          )}
        </div>
      </section>

      {/* CTA + Lingotran */}
      <motion.section
        initial={{ opacity: 0.4, scale: 0.98 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 0.25 }}
        className="relative overflow-hidden rounded-[2rem] bg-lingotran-700 p-8 text-center text-white md:p-14"
      >
        <motion.div
          className="absolute -top-10 -left-10 opacity-15"
          animate={{ rotate: [0, 15, 0] }}
          transition={settle(5)}
          aria-hidden
        >
          <Snowflake className="size-40" strokeWidth={1.5} />
        </motion.div>
        <GraduationCap className="mx-auto mb-4 size-10" />
        <h2 className="text-3xl font-black md:text-5xl">Ready to break the ice?</h2>
        <p className="mx-auto mt-3 max-w-xl text-white/85">
          Create a free host account, pick a game and share the PIN. Your room will thank you.
        </p>
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild size="lg" className="h-12 bg-white px-7 text-base text-navy-950 hover:bg-white/90">
            <Link to="/login?mode=signup">Start hosting — free</Link>
          </Button>
          <Button asChild size="lg" variant="ghost" className="h-12 px-7 text-base text-white hover:bg-white/15">
            <Link to="/join">I have a PIN</Link>
          </Button>
        </div>
      </motion.section>
    </PublicLayout>
  )
}
