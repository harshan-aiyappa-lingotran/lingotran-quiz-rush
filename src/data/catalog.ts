import { supabase } from './supabase'
import { toQuizRushError } from './errors'
import { rpc } from './rpc'
import type { GameMode, GamePack, Question, QuestionAnswer, RoundKind } from './types'

// Game modes, packs and questions. Reads/writes go straight to the tables;
// Row Level Security limits hosts to built-in packs and their own content.

export async function listGameModes(): Promise<GameMode[]> {
  const { data, error } = await supabase.from('game_modes').select('*').order('sort_order')
  if (error) throw toQuizRushError(error)
  return (data ?? []) as GameMode[]
}

export async function listPacks(modeId?: string): Promise<GamePack[]> {
  let query = supabase
    .from('game_packs')
    .select('*, questions(count)')
    .order('owner_id', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: true })
  if (modeId) query = query.eq('mode_id', modeId)
  const { data, error } = await query
  if (error) throw toQuizRushError(error)
  return (data ?? []).map((row) => {
    const { questions, ...rest } = row as GamePack & { questions?: { count: number }[] }
    return { ...rest, question_count: questions?.[0]?.count ?? 0 }
  })
}

export async function getPack(packId: string): Promise<GamePack | null> {
  const { data, error } = await supabase.from('game_packs').select('*').eq('id', packId).maybeSingle()
  if (error) throw toQuizRushError(error)
  return data as GamePack | null
}

export interface PackInput {
  mode_id: string
  title: string
  description: string
  category: string
  difficulty: GamePack['difficulty']
  cover_emoji: string
}

export async function createPack(ownerId: string, input: PackInput): Promise<GamePack> {
  const { data, error } = await supabase
    .from('game_packs')
    .insert({ ...input, owner_id: ownerId })
    .select('*')
    .single()
  if (error) throw toQuizRushError(error)
  return data as GamePack
}

export async function updatePack(packId: string, input: Omit<PackInput, 'mode_id'>): Promise<void> {
  const { error } = await supabase.from('game_packs').update(input).eq('id', packId)
  if (error) throw toQuizRushError(error)
}

export async function deletePack(packId: string): Promise<void> {
  const { error } = await supabase.from('game_packs').delete().eq('id', packId)
  if (error) throw toQuizRushError(error)
}

export async function duplicatePack(packId: string): Promise<string> {
  return rpc<string>('duplicate_pack', { p_pack_id: packId })
}

export async function listQuestions(packId: string): Promise<Question[]> {
  const { data, error } = await supabase
    .from('questions')
    .select('*')
    .eq('pack_id', packId)
    .order('position')
    .order('created_at')
  if (error) throw toQuizRushError(error)
  return (data ?? []) as Question[]
}

export interface QuestionInput {
  kind: RoundKind
  content: Record<string, unknown>
  answer: QuestionAnswer
  explanation: string | null
}

export async function createQuestion(packId: string, position: number, input: QuestionInput): Promise<void> {
  const { error } = await supabase.from('questions').insert({ ...input, pack_id: packId, position })
  if (error) throw toQuizRushError(error)
}

export async function updateQuestion(questionId: string, input: QuestionInput): Promise<void> {
  const { error } = await supabase.from('questions').update(input).eq('id', questionId)
  if (error) throw toQuizRushError(error)
}

export async function deleteQuestion(questionId: string): Promise<void> {
  const { error } = await supabase.from('questions').delete().eq('id', questionId)
  if (error) throw toQuizRushError(error)
}

export async function moveQuestion(a: Question, b: Question): Promise<void> {
  // Swap positions of two questions.
  const first = await supabase.from('questions').update({ position: b.position }).eq('id', a.id)
  if (first.error) throw toQuizRushError(first.error)
  const second = await supabase.from('questions').update({ position: a.position }).eq('id', b.id)
  if (second.error) throw toQuizRushError(second.error)
}
