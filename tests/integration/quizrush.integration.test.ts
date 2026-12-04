/**
 * QuizRush end-to-end database tests against a REAL Supabase project.
 *
 * Every player is a separate Supabase client (separate identity), exactly as on
 * separate phones. The suite is SKIPPED unless these are set (env or a
 * gitignored .env.test.local):
 *
 *   SUPABASE_URL                (or VITE_SUPABASE_URL)
 *   SUPABASE_PUBLISHABLE_KEY    (or VITE_SUPABASE_PUBLISHABLE_KEY)
 *   SUPABASE_SERVICE_ROLE_KEY   test-only: creates confirmed host users and
 *                               fast-forwards round clocks. NEVER use it in
 *                               frontend code or commit it.
 *
 * Run: npm run test:integration
 */
import { existsSync, readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// --- environment ---------------------------------------------------------------
function parseEnvFile(relative: string): Record<string, string> {
  const path = new URL(relative, import.meta.url)
  if (!existsSync(path)) return {}
  const out: Record<string, string> = {}
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (!m || line.trim().startsWith('#')) continue
    out[m[1]!] = m[2]!.replace(/^['"]|['"]$/g, '')
  }
  return out
}
const fileEnv = { ...parseEnvFile('../../.env.local'), ...parseEnvFile('../../.env.test.local') }
const env = (k: string) => process.env[k] ?? fileEnv[k]
const URL_ = env('SUPABASE_URL') ?? env('VITE_SUPABASE_URL')
const PUBLISHABLE = env('SUPABASE_PUBLISHABLE_KEY') ?? env('VITE_SUPABASE_PUBLISHABLE_KEY')
const SERVICE = env('SUPABASE_SERVICE_ROLE_KEY')
const configured = Boolean(URL_ && PUBLISHABLE && SERVICE)

// --- helpers ---------------------------------------------------------------------
const opts = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const newClient = () => createClient(URL_!, PUBLISHABLE!, opts)

type Json = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
interface Player {
  client: SupabaseClient
  session_id: string
  player_id: string
  token: string
}
interface Result<T = Json> {
  data: T | null
  error: string | null
}

async function call<T = Json>(client: SupabaseClient, fn: string, args: Json = {}): Promise<Result<T>> {
  const { data, error } = await client.rpc(fn, args)
  return { data: (data ?? null) as T | null, error: error ? error.message : null }
}

const creds = (p: Player) => ({ p_session_id: p.session_id, p_player_id: p.player_id, p_token: p.token })
const view = async (p: Player) => (await call(p.client, 'get_player_state', creds(p))).data!

const runId = Math.random().toString(36).slice(2, 8)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

describe.skipIf(!configured)('QuizRush on a live Supabase project', () => {
  let admin: SupabaseClient
  let host: SupabaseClient
  let intruder: SupabaseClient
  let hostId = ''
  let intruderId = ''
  const packByMode = new Map<string, string>()
  const channels: { client: SupabaseClient; channel: ReturnType<SupabaseClient['channel']> }[] = []

  /** Server "now" in ms (the database clock, not this machine's). */
  async function serverNow(): Promise<number> {
    const { data } = await call<string>(newClient(), 'server_time')
    return Date.parse(data!)
  }

  /** Move a round's clock relative to the database clock (test-only, service role). */
  async function shiftRound(roundId: string, fields: { opensAgoMs?: number; endsInMs?: number }) {
    const now = await serverNow()
    const patch: Json = {}
    if (fields.opensAgoMs !== undefined) patch.opens_at = new Date(now - fields.opensAgoMs).toISOString()
    if (fields.endsInMs !== undefined) patch.ends_at = new Date(now + fields.endsInMs).toISOString()
    const { error } = await admin.from('rounds').update(patch).eq('id', roundId)
    if (error) {
      throw new Error(
        `service role could not update rounds (${error.message}). ` +
          'Make sure service_role has table privileges in the public schema.',
      )
    }
  }

  async function createHost(label: string) {
    const email = `quizrush-${label}-${runId}@example.com`
    const password = `Qr-${runId}-${Math.random().toString(36).slice(2)}!`
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: `Test ${label}` },
    })
    if (error) throw error
    const client = newClient()
    const signIn = await client.auth.signInWithPassword({ email, password })
    if (signIn.error) throw signIn.error
    return { client, id: data.user.id }
  }

  async function newGame(mode: string, settings: Json = {}) {
    const r = await call<{ session_id: string; pin: string }>(host, 'create_session', {
      p_mode_id: mode,
      p_pack_id: packByMode.get(mode),
      p_title: null,
      p_settings: settings,
    })
    if (r.error) throw new Error(r.error)
    return r.data!
  }

  async function join(pin: string, nickname: string, avatar = 'fox'): Promise<Player & Json> {
    const client = newClient()
    const r = await call(client, 'join_session', { p_pin: pin, p_nickname: nickname, p_avatar: avatar })
    return { client, ...(r.data ?? {}), error: r.error ?? r.data?.error } as Player & Json
  }

  const hostState = async (sessionId: string) => (await call(host, 'get_host_state', { p_session_id: sessionId })).data!

  beforeAll(async () => {
    admin = createClient(URL_!, SERVICE!, opts)
    ;({ client: host, id: hostId } = await createHost('host'))
    ;({ client: intruder, id: intruderId } = await createHost('intruder'))
    const { data, error } = await host
      .from('game_packs')
      .select('id, mode_id')
      .is('owner_id', null)
      .order('id')
    if (error) throw error
    for (const p of data ?? []) if (!packByMode.has(p.mode_id)) packByMode.set(p.mode_id, p.id)
  })

  afterAll(async () => {
    for (const { client, channel } of channels) await client.removeChannel(channel)
    // Sessions, players, rounds, votes, scores and own packs cascade from the users.
    if (hostId) await admin.auth.admin.deleteUser(hostId)
    if (intruderId) await admin.auth.admin.deleteUser(intruderId)
  })

  // ---------------------------------------------------------------------------
  it('catalogue: modes are public, answer keys are not', async () => {
    const anon = newClient()
    const modes = await anon.from('game_modes').select('id')
    expect(modes.error).toBeNull()
    expect(modes.data).toHaveLength(6)
    expect(packByMode.size).toBe(6)

    const questions = await anon.from('questions').select('id, answer').limit(1)
    expect(questions.error).not.toBeNull() // anon has no privilege at all

    const hostQuestions = await host.from('questions').select('id').limit(5)
    expect(hostQuestions.error).toBeNull()
    expect(hostQuestions.data!.length).toBeGreaterThan(0)

    const profile = await host.from('profiles').select('id, display_name').eq('id', hostId).single()
    expect(profile.data?.display_name).toBe('Test host')
  })

  it('only signed-in hosts can create sessions; PINs are well-formed and unique', async () => {
    const anonCreate = await call(newClient(), 'create_session', {
      p_mode_id: 'rapid-fire',
      p_pack_id: packByMode.get('rapid-fire'),
      p_title: null,
      p_settings: {},
    })
    expect(anonCreate.error).not.toBeNull()

    const a = await newGame('this-or-that')
    const b = await newGame('this-or-that')
    expect(a.pin).toMatch(/^[A-HJ-NP-Z2-9]{6}$/)
    expect(b.pin).toMatch(/^[A-HJ-NP-Z2-9]{6}$/)
    expect(a.pin).not.toBe(b.pin)
    await call(host, 'end_session', { p_session_id: a.session_id })
    await call(host, 'end_session', { p_session_id: b.session_id })
  })

  it('Realtime broadcasts reach subscribers (players joined, game started)', async () => {
    const g = await newGame('this-or-that', { rounds: 1 })
    const watcher = newClient()
    const events: string[] = []
    const channel = watcher.channel(`quizrush:${g.session_id}`, { config: { private: false } })
    channels.push({ client: watcher, channel })
    await new Promise<void>((resolve, reject) => {
      channel
        .on('broadcast', { event: 'players' }, () => events.push('players'))
        .on('broadcast', { event: 'state' }, () => events.push('state'))
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') resolve()
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') reject(new Error(status))
        })
    })
    await join(g.pin, 'Watcher')
    await call(host, 'start_session', { p_session_id: g.session_id })
    for (let i = 0; i < 40 && !(events.includes('players') && events.includes('state')); i++) await sleep(250)
    expect(events).toContain('players')
    expect(events).toContain('state')
    await call(host, 'end_session', { p_session_id: g.session_id })
  })

  it('polling: small reads, versions, presence; votes are not broadcast', async () => {
    const g = await newGame('this-or-that', { rounds: 2, duration_seconds: 30 })
    const a = await join(g.pin, 'Poll A')
    const b = await join(g.pin, 'Poll B')
    const poll = async (p: Player) => (await call(p.client, 'poll_player_state', creds(p))).data!
    const hostPoll = async () => (await call(host, 'poll_host_state', { p_session_id: g.session_id })).data!

    const p0 = await poll(a)
    expect(p0.version).toBe((await view(a)).version)
    expect(p0.player_count).toBe(2)
    expect(JSON.stringify(p0).length).toBeLessThan(400)
    expect((await call(a.client, 'poll_player_state', { ...creds(a), p_token: 'z'.repeat(48) })).error).not.toBeNull()
    expect((await call(intruder, 'poll_host_state', { p_session_id: g.session_id })).error).not.toBeNull()
    expect((await call(a.client, 'poll_host_state', { p_session_id: g.session_id })).error).not.toBeNull()

    // Presence comes from polls, not Realtime.
    const h0 = await hostPoll()
    expect(h0.online_count).toBe(2)
    expect(h0.version).toBe((await hostState(g.session_id)).version)
    expect((await poll(a)).host_online).toBe(true)

    // A join changes the host's version (new roster) but not the players'.
    const c = await join(g.pin, 'Poll C')
    expect((await hostPoll()).version).not.toBe(h0.version)
    const p1 = await poll(a)
    expect(p1.version).toBe(p0.version)
    expect(p1.player_count).toBe(3)

    const watcher = newClient()
    const events: string[] = []
    const channel = watcher.channel(`quizrush:${g.session_id}`, { config: { private: false } })
    channels.push({ client: watcher, channel })
    await new Promise<void>((resolve, reject) => {
      for (const event of ['progress', 'state', 'players']) channel.on('broadcast', { event }, () => events.push(event))
      channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') resolve()
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') reject(new Error(status))
      })
    })

    await call(host, 'start_session', { p_session_id: g.session_id })
    const round = (await view(a)).round
    await shiftRound(round.id, { opensAgoMs: 1000 })
    const before = await poll(a)
    await call(b.client, 'submit_vote', { ...creds(b), p_round_id: round.id, p_choice: 'a' })
    const after = await poll(a)
    expect(after.version).toBe(before.version) // counters only
    expect(after.answered_count).toBe(1)
    expect(after.live_counts).toEqual({ a: 1, b: 0 })

    await call(a.client, 'submit_vote', { ...creds(a), p_round_id: round.id, p_choice: 'b' })
    await call(c.client, 'submit_vote', { ...creds(c as Player), p_round_id: round.id, p_choice: 'b' })
    const revealed = await poll(a) // everyone answered: this read reveals the round
    expect(revealed.version).not.toBe(before.version)
    expect((await view(a)).round.status).toBe('revealed')
    for (let i = 0; i < 20 && !events.includes('state'); i++) await sleep(250)
    expect(events).toContain('state')
    expect(events).not.toContain('progress')
    await call(host, 'end_session', { p_session_id: g.session_id })
  })

  it('concurrent reads and votes at a deadline do not deadlock', async () => {
    const g = await newGame('this-or-that', { rounds: 1, duration_seconds: 30 })
    const players: Player[] = []
    for (let i = 0; i < 6; i++) players.push((await join(g.pin, `Rush ${i}`)) as Player)
    await call(host, 'start_session', { p_session_id: g.session_id })
    const round = (await view(players[0])).round
    await shiftRound(round.id, { opensAgoMs: 1000, endsInMs: 600 })

    // Votes, polls, full reads and host reads all racing the reveal.
    const results = await Promise.all([
      ...players.map((p, i) => call(p.client, 'submit_vote', { ...creds(p), p_round_id: round.id, p_choice: i % 2 ? 'a' : 'b' })),
      ...Array.from({ length: 4 }, () => players.map((p) => call(p.client, 'poll_player_state', creds(p)))).flat(),
      ...players.map((p) => call(p.client, 'get_player_state', creds(p))),
      call(host, 'poll_host_state', { p_session_id: g.session_id }),
      call(host, 'get_host_state', { p_session_id: g.session_id }),
      sleep(700).then(() => Promise.all(players.map((p) => call(p.client, 'poll_player_state', creds(p))))),
    ])
    const errors = results.flat().map((r) => r.error).filter((e): e is string => Boolean(e))
    expect(errors.filter((e) => /deadlock|could not serialize|canceling statement/i.test(e))).toEqual([])
    // Late votes may be refused once the round is revealed; nothing else may fail.
    expect(errors.filter((e) => !/round_closed|time_up|already_answered/.test(e))).toEqual([])

    for (let i = 0; i < 20; i++) {
      if ((await view(players[0])).round.status === 'revealed') break
      await sleep(300)
    }
    expect((await view(players[0])).round.status).toBe('revealed')
    await call(host, 'end_session', { p_session_id: g.session_id })
  })

  // ---------------------------------------------------------------------------
  describe('Would You Rather — full round cycle', () => {
    let g: { session_id: string; pin: string }
    let a: Player, b: Player, c: Player

    it('joining: valid, invalid PIN, duplicate and unsafe nicknames, unicode', async () => {
      g = await newGame('would-you-rather', { rounds: 3, duration_seconds: 10, read_seconds: 0 })
      a = await join(g.pin, 'Asha', 'owl')
      b = await join(g.pin, 'Ben', 'cat')
      c = await join(g.pin, 'Chen', 'robot')
      expect([a, b, c].every((p) => p.player_id && p.token)).toBe(true)
      expect((await join('ZZZZZZ', 'Dee')).error).toBe('invalid_pin')
      expect((await join(g.pin, 'asha')).error).toBe('nickname_taken')
      expect((await join(g.pin, '<script>')).error).toBe('invalid_nickname')
      expect((await join(g.pin, 'Zoë Müller')).player_id).toBeTruthy()
      expect((await join(g.pin, 'अनन्या')).player_id).toBeTruthy()
    })

    it('player tokens are required; the host check cannot be bypassed', async () => {
      const bad = await call(a.client, 'get_player_state', { ...creds(a), p_token: 'x'.repeat(48) })
      expect(bad.error).toBe('not_a_player')

      expect((await call(intruder, 'start_session', { p_session_id: g.session_id })).error).toBe('not_session_host')
      expect((await call(intruder, 'get_host_state', { p_session_id: g.session_id })).error).toBe('not_session_host')
      expect((await call(intruder, 'end_session', { p_session_id: g.session_id })).error).toBe('not_session_host')
      const hidden = await intruder.from('sessions').select('id').eq('id', g.session_id)
      expect(hidden.data).toEqual([]) // RLS hides other hosts' sessions

      // Nobody can write scores directly — not players, not even the host.
      const anonWrite = await a.client.from('players').update({ score: 9999 }).eq('session_id', g.session_id)
      expect(anonWrite.error).not.toBeNull()
      const hostWrite = await host.from('players').update({ score: 9999 }).eq('session_id', g.session_id)
      expect(hostWrite.error).not.toBeNull()
      const scoreInsert = await host.from('scores').insert({ session_id: g.session_id, player_id: a.player_id, points: 500, reason: 'correct' })
      expect(scoreInsert.error).not.toBeNull()
    })

    it('round 1: get-ready, votes, duplicates, live counts, deadline auto-reveal', async () => {
      expect((await call(host, 'open_lobby', { p_session_id: g.session_id })).error).toBeNull()
      expect((await call(host, 'start_session', { p_session_id: g.session_id })).error).toBeNull()
      let s = await view(a)
      expect(s.session.status).toBe('in_progress')
      expect(s.round.index).toBe(1)
      expect(s.round.status).toBe('active') // ≥ 3s get-ready before the first round
      const roundId = s.round.id
      expect((await call(a.client, 'submit_vote', { ...creds(a), p_round_id: roundId, p_choice: 'a' })).error).toBe('round_not_open')

      await shiftRound(roundId, { opensAgoMs: 1_000 })
      expect((await call(a.client, 'submit_vote', { ...creds(a), p_round_id: roundId, p_choice: 'a' })).error).toBeNull()
      expect((await call(a.client, 'submit_vote', { ...creds(a), p_round_id: roundId, p_choice: 'b' })).error).toBe('already_answered')
      expect((await call(b.client, 'submit_vote', { ...creds(b), p_round_id: roundId, p_choice: 'x' })).error).toBe('invalid_choice')
      await call(b.client, 'submit_vote', { ...creds(b), p_round_id: roundId, p_choice: 'b' })
      await call(c.client, 'submit_vote', { ...creds(c), p_round_id: roundId, p_choice: 'a' })

      s = await view(a)
      expect(s.round.live_counts).toEqual({ a: 2, b: 1 })
      expect(s.round.status).toBe('voting') // 5 players, only 3 voted

      await shiftRound(roundId, { endsInMs: -1_000 })
      s = await view(b) // any state read applies the server clock
      expect(s.round.status).toBe('revealed')
      expect(s.round.results.majority).toBe('a')
      expect(s.round.results.percent.a).toBe(67)
      expect(s.round.my_points).toBe(20) // participation only — majority is not rewarded
      expect((await call(c.client, 'submit_vote', { ...creds(c), p_round_id: roundId, p_choice: 'a' })).error).toBe('round_closed')
    })

    it('round 2: idempotent Next, pause/resume shifts deadlines, early reveal when everyone answered', async () => {
      const r1 = (await hostState(g.session_id)).round.id
      const n1 = await call(host, 'next_round', { p_session_id: g.session_id, p_expected_round_id: r1 })
      expect(n1.data?.completed).toBe(false)
      const n2 = await call(host, 'next_round', { p_session_id: g.session_id, p_expected_round_id: r1 })
      expect(n2.data?.stale).toBe(true) // double click cannot skip a round

      expect((await call(host, 'pause_session', { p_session_id: g.session_id })).error).toBeNull()
      let s = await view(a)
      expect(s.session.status).toBe('paused')
      expect((await call(a.client, 'submit_vote', { ...creds(a), p_round_id: s.round.id, p_choice: 'a' })).error).toBe('session_paused')

      const before = (await admin.from('rounds').select('ends_at').eq('id', s.round.id).single()).data!.ends_at as string
      const pausedAt = (await admin.from('sessions').select('paused_at').eq('id', g.session_id).single()).data!.paused_at as string
      await admin.from('sessions').update({ paused_at: new Date(Date.parse(pausedAt) - 30_000).toISOString() }).eq('id', g.session_id)
      expect((await call(host, 'resume_session', { p_session_id: g.session_id })).error).toBeNull()
      const after = (await admin.from('rounds').select('ends_at').eq('id', s.round.id).single()).data!.ends_at as string
      expect(Date.parse(after) - Date.parse(before)).toBeGreaterThanOrEqual(29_000)

      await shiftRound(s.round.id, { opensAgoMs: 1_000 })
      await Promise.all(
        [a, b, c].map((p) => call(p.client, 'submit_vote', { ...creds(p), p_round_id: s.round.id, p_choice: 'b' })),
      )
      const extras = (await hostState(g.session_id)).players.filter((p: Json) => !['Asha', 'Ben', 'Chen'].includes(p.nickname))
      expect(extras).toHaveLength(2)
      for (const p of extras) await call(host, 'remove_player', { p_session_id: g.session_id, p_player_id: p.id })
      s = await hostState(g.session_id)
      expect(s.round.status).toBe('revealed')
      expect(s.players).toHaveLength(3)
    })

    it('host bonus, final results, leaderboard aggregation and reconnection', async () => {
      expect((await call(host, 'award_bonus', { p_session_id: g.session_id, p_player_id: b.player_id, p_points: 30, p_note: 'Great story' })).error).toBeNull()
      expect((await call(host, 'award_bonus', { p_session_id: g.session_id, p_player_id: b.player_id, p_points: 30, p_note: null })).error).toBe('already_awarded')
      expect((await call(host, 'award_bonus', { p_session_id: g.session_id, p_player_id: a.player_id, p_points: 999, p_note: null })).error).toBe('invalid_points')

      // Reconnect: a brand-new client with the stored id + token resumes the same player.
      const reconnected = { ...a, client: newClient() }
      const resumed = await view(reconnected)
      expect(resumed.me.id).toBe(a.player_id)
      expect(resumed.me.score).toBe(40)

      expect((await call(host, 'end_session', { p_session_id: g.session_id })).error).toBeNull()
      const res = (await call(newClient(), 'get_session_results', { p_session_id: g.session_id })).data!
      expect(res.ready).toBe(true)
      expect(res.standings.map((e: Json) => [e.nickname, e.score, e.rank])).toEqual([
        ['Ben', 70, 1],
        ['Asha', 40, 2],
        ['Chen', 40, 2],
      ])
      expect(res.awards.length).toBeGreaterThan(0)
      const lb = (await call(newClient(), 'get_leaderboard', { p_session_id: g.session_id })).data!
      expect(lb.visible).toBe(true)
      expect(lb.leaderboard.map((e: Json) => e.nickname)).toEqual(['Ben', 'Asha', 'Chen'])
    })
  })

  // ---------------------------------------------------------------------------
  it('Rapid Fire: no answer-key leak, scoring with speed bonus, duplicates, simultaneous answers', async () => {
    const g = await newGame('rapid-fire', { rounds: 2, duration_seconds: 20, leaderboard: 'always' })
    const players = await Promise.all(['Xi', 'Yara', 'Zed', 'Ola'].map((n) => join(g.pin, n)))
    const [x, y] = players as [Player, Player]
    await call(host, 'start_session', { p_session_id: g.session_id })
    let sx = await view(x)
    expect(sx.round.content.options).toHaveLength(3) // Staffroom Q1 has three options
    expect(sx.round).not.toHaveProperty('answer_key')
    expect(sx.round.content).not.toHaveProperty('correct')
    expect(sx.round.results ?? null).toBeNull()

    await shiftRound(sx.round.id, { opensAgoMs: 2_000 })
    // Range is checked before the insert, so a bad choice does not use up the answer.
    expect((await call(y.client, 'submit_answer', { ...creds(y), p_round_id: sx.round.id, p_answer: { choice: 7 } })).error).toBe('invalid_answer')
    // Three phones answer at the same moment (Xi is right: "A map").
    const others = players.filter((p) => p !== y)
    const answers = await Promise.all(
      others.map((p) => call(p.client, 'submit_answer', { ...creds(p), p_round_id: sx.round.id, p_answer: { choice: p === x ? 2 : 0 } })),
    )
    expect(answers.map((r) => r.error)).toEqual([null, null, null])
    // One phone double-submits at the same moment: exactly one request wins.
    const dupes = await Promise.all(
      [0, 1].map(() => call(y.client, 'submit_answer', { ...creds(y), p_round_id: sx.round.id, p_answer: { choice: 0 } })),
    )
    expect(dupes.filter((r) => r.error === null)).toHaveLength(1)
    expect(dupes.filter((r) => r.error === 'already_answered')).toHaveLength(1)

    sx = await view(x)
    expect(sx.round.status).toBe('revealed') // everyone answered
    expect(sx.round.results.correct).toBe(2)
    expect(sx.round.mine.is_correct).toBe(true)
    expect(sx.round.my_points).toBeGreaterThanOrEqual(100)
    expect(sx.round.my_points).toBeLessThanOrEqual(150)
    const sy = await view(y)
    expect(sy.round.my_points).toBe(0) // wrong answers are never penalised
    expect(sy.leaderboard[0].nickname).toBe('Xi')
  })

  it('Rapid Fire staffroom pack includes discussion rounds with a reveal', async () => {
    const g = await newGame('rapid-fire', { rounds: 9, read_seconds: 0 })
    await join(g.pin, 'Solo')
    await call(host, 'start_session', { p_session_id: g.session_id })
    for (let i = 0; i < 7; i++) {
      const hs = await hostState(g.session_id)
      await call(host, 'next_round', { p_session_id: g.session_id, p_expected_round_id: hs.round.id })
    }
    let hs = await hostState(g.session_id)
    expect(hs.round.kind).toBe('discussion')
    expect(hs.round.index).toBe(8)
    await call(host, 'next_round', { p_session_id: g.session_id, p_expected_round_id: hs.round.id })
    await call(host, 'reveal_current_round', { p_session_id: g.session_id })
    hs = await hostState(g.session_id)
    expect(hs.round.results.reveal).toContain('I give up')
    const last = await call(host, 'next_round', { p_session_id: g.session_id, p_expected_round_id: hs.round.id })
    expect(last.data?.completed).toBe(true)
  })

  it('Two Truths and a Lie: private until reveal, no self-voting, author scoring', async () => {
    const g = await newGame('two-truths-and-a-lie', { duration_seconds: 20 })
    const p1 = await join(g.pin, 'Priya')
    const p2 = await join(g.pin, 'Omar')
    const p3 = await join(g.pin, 'Lena')
    await call(host, 'start_session', { p_session_id: g.session_id })
    expect((await view(p1)).session.phase).toBe('submissions')
    expect((await call(p1.client, 'submit_statements', { ...creds(p1), p_statements: ['I have been to Peru', 'I play the sitar', 'I hate chocolate'], p_lie_index: 2 })).error).toBeNull()
    expect((await call(p2.client, 'submit_statements', { ...creds(p2), p_statements: ['a', 'b', 'c'], p_lie_index: 0 })).error).toBe('invalid_statements')
    await call(p2.client, 'submit_statements', { ...creds(p2), p_statements: ['I can juggle', 'I was born in Cairo', 'I own a boat'], p_lie_index: 0 })
    expect((await call(host, 'close_submissions', { p_session_id: g.session_id })).error).toBeNull()
    expect((await hostState(g.session_id)).session.round_count).toBe(2)

    let v1 = await view(p1)
    await shiftRound(v1.round.id, { opensAgoMs: 1_000 })
    v1 = await view(p1)
    let v3 = await view(p3)
    const roundJson = JSON.stringify(v3.round)
    expect(roundJson).not.toContain('lie_index')
    expect(roundJson).not.toContain('author')

    const author = v1.round.is_mine ? p1 : p2
    const other = author === p1 ? p2 : p1
    const lie = author === p1 ? '2' : '0'
    expect((await call(author.client, 'submit_vote', { ...creds(author), p_round_id: v1.round.id, p_choice: '1' })).error).toBe('cannot_vote_own')
    await call(other.client, 'submit_vote', { ...creds(other), p_round_id: v1.round.id, p_choice: lie })
    await call(p3.client, 'submit_vote', { ...creds(p3), p_round_id: v1.round.id, p_choice: lie === '0' ? '1' : '0' })

    v3 = await view(p3)
    expect(v3.round.status).toBe('revealed')
    expect(String(v3.round.results.lie_index)).toBe(lie)
    expect(v3.round.results.author.id).toBe(author.player_id)
    expect(v3.round.my_points).toBe(20) // fooled → participation
    expect((await view(other)).round.my_points).toBe(100) // spotted the lie
    expect((await view(author)).round.my_points).toBe(70) // participation + challenge winner
  })

  it('Who Am I: clues unlock on the server clock; attempts are limited; clue bonus', async () => {
    const g = await newGame('who-am-i', { duration_seconds: 40, read_seconds: 0 })
    const w1 = await join(g.pin, 'Wes')
    const w2 = await join(g.pin, 'Mia')
    await call(host, 'start_session', { p_session_id: g.session_id })
    let wv = await view(w1)
    expect(wv.round.content.clues).toHaveLength(1)
    expect(wv.round.content.clue_count).toBe(4)

    await shiftRound(wv.round.id, { opensAgoMs: 11_000, endsInMs: 29_000 })
    wv = await view(w1)
    expect(wv.round.content.clues).toHaveLength(2)

    let r = await call(w1.client, 'submit_answer', { ...creds(w1), p_round_id: wv.round.id, p_answer: { guess: 'Newton' } })
    expect(r.data).toMatchObject({ correct: false, attempts_left: 2 })
    r = await call(w1.client, 'submit_answer', { ...creds(w1), p_round_id: wv.round.id, p_answer: { guess: 'albert einstien' } })
    expect(r.data?.correct).toBe(true) // small typo forgiven
    expect((await call(w1.client, 'submit_answer', { ...creds(w1), p_round_id: wv.round.id, p_answer: { guess: 'Einstein' } })).error).toBe('already_answered')
    for (let i = 0; i < 3; i++) await call(w2.client, 'submit_answer', { ...creds(w2), p_round_id: wv.round.id, p_answer: { guess: 'Tesla' } })
    expect((await call(w2.client, 'submit_answer', { ...creds(w2), p_round_id: wv.round.id, p_answer: { guess: 'Tesla' } })).error).toBe('no_attempts_left')

    wv = await view(w1)
    expect(wv.round.status).toBe('revealed')
    expect(wv.round.results.answer).toBe('Albert Einstein')
    expect(wv.round.my_points).toBe(150) // 100 + 2 hidden clues × 25
  })

  it('Guess the Emoji: answers are normalised; expired sessions close and stop accepting players', async () => {
    const g = await newGame('guess-the-emoji', { read_seconds: 0 })
    const e1 = await join(g.pin, 'Eve')
    await call(host, 'start_session', { p_session_id: g.session_id })
    let ev = await view(e1)
    await shiftRound(ev.round.id, { opensAgoMs: 1_000 })
    const r = await call(e1.client, 'submit_answer', { ...creds(e1), p_round_id: ev.round.id, p_answer: { guess: 'lion king!' } })
    expect(r.data?.correct).toBe(true)
    ev = await view(e1)
    expect(ev.round.status).toBe('revealed')
    expect(ev.round.my_points).toBeGreaterThanOrEqual(100)

    await admin.from('sessions').update({ expires_at: new Date((await serverNow()) - 60_000).toISOString() }).eq('id', g.session_id)
    ev = await view(e1)
    expect(ev.session.status).toBe('completed')
    expect(ev.session.end_reason).toBe('expired')
    expect((await join(g.pin, 'Late')).error).toBe('invalid_pin')
  })

  it('content: validation, ownership and pack duplication', async () => {
    const own = await host.from('game_packs').insert({ mode_id: 'rapid-fire', owner_id: hostId, title: 'Mine' }).select('id').single()
    expect(own.error).toBeNull()
    const bad = await host.from('questions').insert({ pack_id: own.data!.id, content: { prompt: 'Q one?', options: ['a', 'b'] }, answer: { correct: 5 } })
    expect(bad.error?.message).toMatch(/invalid_content/)
    const good = await host.from('questions').insert({ pack_id: own.data!.id, content: { prompt: 'Q one?', options: ['a', 'b'] }, answer: { correct: 1 } })
    expect(good.error).toBeNull()
    const steal = await intruder.from('questions').insert({ pack_id: own.data!.id, content: { prompt: 'Q one?', options: ['a', 'b'] }, answer: { correct: 1 } })
    expect(steal.error).not.toBeNull()
    const dup = await call(intruder, 'duplicate_pack', { p_pack_id: packByMode.get('rapid-fire') })
    expect(dup.error).toBeNull()

    const dash = (await call(host, 'get_host_dashboard', { p_limit: 20 })).data!
    expect(dash.stats.sessions).toBeGreaterThanOrEqual(6)
    expect(dash.stats.packs).toBe(1)
  })
})
