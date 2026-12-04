// Shapes returned by the QuizRush RPCs (see supabase/migrations/*_engine.sql).

export type Engine = 'poll' | 'lie' | 'quiz' | 'clues' | 'guess'
export type SessionStatus = 'created' | 'waiting' | 'in_progress' | 'paused' | 'completed'
export type SessionPhase = 'lobby' | 'submissions' | 'rounds' | 'final'
export type RoundStatus = 'pending' | 'active' | 'voting' | 'revealed' | 'completed'
export type RoundKind = 'question' | 'discussion'
export type LeaderboardVisibility = 'always' | 'after_reveal' | 'end'
export type EndReason = 'finished' | 'ended_by_host' | 'cancelled' | 'expired'

export interface ScoringSettings {
  correct: number
  lie_guess: number
  participation: number
  challenge_winner: number
  speed_bonus_max: number
  clue_bonus: number
  creativity_max: number
}

export interface SessionSettings {
  rounds: number
  duration_seconds: number
  read_seconds: number
  discussion_seconds: number
  submission_seconds: number
  leaderboard: LeaderboardVisibility
  teams: number
  speed_bonus: boolean
  max_players: number
  allow_late_join: boolean
  auto_reveal: boolean
  live_results: boolean
  shuffle: boolean
  use_player_submissions: boolean
  max_attempts: number
  scoring: ScoringSettings
}

export interface GameMode {
  id: string
  name: string
  tagline: string
  description: string
  engine: Engine
  priority: number
  default_settings: Partial<SessionSettings>
  is_enabled: boolean
  sort_order: number
}

export interface GamePack {
  id: string
  mode_id: string
  owner_id: string | null
  title: string
  description: string
  category: string
  difficulty: 'easy' | 'medium' | 'hard' | 'mixed'
  cover_emoji: string
  created_at: string
  updated_at: string
  question_count?: number
}

// --- question content per engine -------------------------------------------
export interface PollContent { prompt?: string; option_a: string; option_b: string; emoji_a?: string; emoji_b?: string }
export interface QuizContent { prompt: string; options: string[]; visual?: string }
export interface LieContent { statements: string[] }
export interface CluesContent { clues: string[]; category?: string; clue_count?: number; next_clue_at?: string | null }
export interface GuessContent { emojis: string; category?: string; hint?: string }
export interface DiscussionContent { prompt: string; example?: string }

export type QuestionContent = PollContent | QuizContent | LieContent | CluesContent | GuessContent | DiscussionContent

export interface QuestionAnswer {
  correct?: number
  lie_index?: number
  answer?: string
  accept?: string[]
  reveal?: string
}

export interface Question {
  id: string
  pack_id: string
  position: number
  kind: RoundKind
  content: Record<string, unknown>
  answer: QuestionAnswer
  explanation: string | null
  difficulty: 'easy' | 'medium' | 'hard' | null
  duration_seconds: number | null
}

// --- live state ---------------------------------------------------------------
export interface PlayerSummary {
  id: string
  nickname: string
  avatar: string
  team: number | null
  // host only
  score?: number | null
  last_seen_at?: string | null
  online?: boolean
  submitted?: boolean | null
}

export interface LeaderboardEntry {
  player_id: string
  nickname: string
  avatar: string
  team: number | null
  score: number
  rank: number
}

export interface TeamStanding { team: number; score: number; players: number; rank: number }

export interface PollResults {
  type: 'poll'
  counts: { a: number; b: number }
  total: number
  percent: { a: number; b: number }
  majority: 'a' | 'b' | 'tie'
  explanation?: string | null
}
export interface LieResults {
  type: 'lie'
  counts: Record<'0' | '1' | '2', number>
  total: number
  lie_index: number
  fooled: number
  correct_count: number
  author: { id: string; nickname: string; avatar: string } | null
  explanation?: string | null
}
export interface QuizResults {
  type: 'quiz'
  counts: Record<string, number>
  total: number
  correct: number
  correct_count: number
  explanation?: string | null
}
export interface GuessResults {
  type: 'clues' | 'guess'
  answer: string
  total: number
  correct_count: number
  explanation?: string | null
}
export interface DiscussionResults { type: 'discussion'; reveal?: string | null; explanation?: string | null }

export type RoundResults = PollResults | LieResults | QuizResults | GuessResults | DiscussionResults

export interface MyAnswer {
  choice?: string
  answer?: { choice?: number; guess?: string; clues_seen?: number }
  attempts?: number
  is_correct?: boolean | null
}

export interface RoundState {
  id: string
  index: number
  kind: RoundKind
  status: RoundStatus
  duration_seconds: number
  opens_at: string | null
  ends_at: string | null
  revealed_at: string | null
  content: Record<string, unknown>
  answered_count: number
  eligible_count: number
  max_attempts: number
  is_mine: boolean
  live_counts?: { a: number; b: number }
  mine?: MyAnswer | null
  results?: RoundResults
  my_points?: number
  // host only
  answer_key?: QuestionAnswer
  explanation?: string | null
}

export interface SessionInfo {
  id: string
  title: string
  pin: string
  status: SessionStatus
  phase: SessionPhase
  mode: { id: string; name: string; engine: Engine }
  settings: SessionSettings
  round_count: number
  rounds_done: number
  submissions_deadline: string | null
  submission_count: number | null
  paused_at: string | null
  started_at: string | null
  ended_at: string | null
  end_reason: EndReason | null
  expires_at: string
  player_count: number
  /** Whether the host screen polled in the last 45 s (always true for the host). */
  host_online?: boolean
}

export interface MeInfo {
  id: string
  nickname: string
  avatar: string
  team: number | null
  score: number
  rank: number | null
  submission: { statements: string[]; lie_index: number } | null
}

export interface GameState {
  server_now: string
  /** Changes whenever this client must refetch the full state (see PollState). */
  version: string
  role: 'host' | 'player'
  session: SessionInfo
  round: RoundState | null
  me: MeInfo | null
  leaderboard: LeaderboardEntry[] | null
  teams: TeamStanding[] | null
  /** Host: everyone, in join order. Player: the 48 most recent arrivals, newest first. */
  players: PlayerSummary[]
  rounds: { id: string; index: number; kind: RoundKind; status: RoundStatus }[] | null
}

/**
 * The small, frequent read (`poll_player_state` / `poll_host_state`).
 * When `version` differs from the cached GameState's, refetch the full state;
 * otherwise merge the counters. Absent keys mean "not applicable".
 */
export interface PollState {
  server_now: string
  version: string
  status: SessionStatus
  player_count: number
  round_id?: string
  answered_count?: number
  eligible_count?: number
  live_counts?: { a: number; b: number }
  submission_count?: number
  /** player poll only */
  host_online?: boolean
  /** host poll only */
  online_count?: number
}

export interface PinLookup {
  ok: boolean
  error?: string
  session?: {
    id: string
    title: string
    status: SessionStatus
    mode: { id: string; name: string }
    player_count: number
    joinable: boolean
  }
}

export interface JoinResult {
  ok: boolean
  error?: string
  session_id?: string
  player_id?: string
  token?: string
  nickname?: string
  avatar?: string
  team?: number | null
}

export interface Award {
  key: string
  title: string
  emoji: string
  description: string
  player: { id: string; nickname: string; avatar: string }
  value: string
}

export interface SessionResults {
  session: {
    id: string
    title: string
    status: SessionStatus
    end_reason: EndReason | null
    started_at: string | null
    ended_at: string | null
    teams: number
    mode: { id: string; name: string; engine: Engine }
  }
  is_host: boolean
  ready: boolean
  winner_player_id: string | null
  standings: LeaderboardEntry[] | null
  team_standings: TeamStanding[] | null
  awards: Award[] | null
  stats: {
    players: number
    rounds_played: number
    answers: number
    points_awarded: number
    participation_rate: number
  } | null
}

export interface PublicLeaderboard {
  server_now: string
  session: {
    id: string
    title: string
    status: SessionStatus
    phase: SessionPhase
    mode: { id: string; name: string; engine: Engine }
    leaderboard: LeaderboardVisibility
    teams: number
    round_index: number | null
    round_count: number
    player_count: number
  }
  visible: boolean
  leaderboard: LeaderboardEntry[] | null
  teams: TeamStanding[] | null
}

export interface HostSessionSummary {
  id: string
  title: string
  pin: string
  status: SessionStatus
  phase: SessionPhase
  mode_id: string
  mode_name: string
  created_at: string
  started_at: string | null
  ended_at: string | null
  end_reason: EndReason | null
  round_count: number
  players: number
  winner: { nickname: string; avatar: string; score: number } | null
}

export interface HostDashboard {
  stats: { sessions: number; completed: number; live: number; players: number; answers: number; packs: number }
  sessions: HostSessionSummary[]
}

export interface PlayerCredentials {
  sessionId: string
  playerId: string
  token: string
  nickname: string
  avatar: string
}
