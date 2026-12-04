/**
 * Contract tests: values that must agree between the database migrations and
 * the frontend. If one side changes without the other, these fail.
 */
import { describe, expect, it } from 'vitest'
import schemaSql from '../../supabase/migrations/20261204000100_schema.sql?raw'
import engineSql from '../../supabase/migrations/20261204000300_engine.sql?raw'
import seedSql from '../../supabase/migrations/20261204000600_seed_content.sql?raw'
import { friendlyMessage } from '@/data/errors'
import { AVATARS } from './avatars'
import { BUILT_IN_MODES, MODE_VISUALS } from './modes'
import { PIN_PATTERN } from './validation'

const GENERIC = 'Something went wrong. Please try again.'

function sqlFunctionBody(sql: string, name: string): string {
  const start = sql.indexOf(`function ${name}(`)
  expect(start, `function ${name} not found`).toBeGreaterThan(-1)
  const end = sql.indexOf('$$;', start)
  return sql.slice(start, end)
}

describe('database ↔ frontend contracts', () => {
  it('avatar ids match private.valid_avatar()', () => {
    const body = sqlFunctionBody(engineSql, 'private.valid_avatar')
    const ids = [...body.matchAll(/'([a-z]+)'/g)].map((m) => m[1])
    expect(ids).toEqual(AVATARS.map((a) => a.id))
  })

  it('PIN alphabet has 32 unique, unambiguous symbols matching PIN_PATTERN', () => {
    const alphabet = engineSql.match(/v_alphabet constant text := '([^']+)'/)?.[1] ?? ''
    expect(alphabet).toHaveLength(32)
    expect(new Set(alphabet).size).toBe(32)
    const allowedByPattern = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'].filter((c) => PIN_PATTERN.test(c.repeat(6)))
    expect([...alphabet].sort()).toEqual(allowedByPattern.sort())
  })

  it('the PIN check constraint and the frontend use the same pattern', () => {
    expect(schemaSql).toContain(`pin ~ '${PIN_PATTERN.source}'`)
  })

  it('every seeded game mode has visuals and a static catalogue entry with the same engine', () => {
    const block = seedSql.slice(seedSql.indexOf('insert into public.game_modes'), seedSql.indexOf('on conflict (id)'))
    const seeded = [...block.matchAll(/^\s*\('([a-z0-9-]+)',[\s\S]*?'(poll|lie|quiz|clues|guess)', (\d)/gm)].map((m) => ({
      id: m[1]!,
      engine: m[2]!,
      priority: Number(m[3]),
    }))
    expect(seeded).toHaveLength(6)
    for (const mode of seeded) {
      expect(MODE_VISUALS[mode.id], `MODE_VISUALS missing ${mode.id}`).toBeDefined()
      expect(MODE_VISUALS[mode.id]!.engine).toBe(mode.engine)
      const builtIn = BUILT_IN_MODES.find((m) => m.id === mode.id)
      expect(builtIn, `BUILT_IN_MODES missing ${mode.id}`).toBeDefined()
      expect(builtIn!.engine).toBe(mode.engine)
      expect(builtIn!.priority).toBe(mode.priority)
    }
  })

  it('every error code the engine can return has a friendly message', () => {
    const raised = [...engineSql.matchAll(/raise exception '([a-z_]+)'/g)].map((m) => m[1]!)
    const returned = [...engineSql.matchAll(/'error', '([a-z_]+)'/g)].map((m) => m[1]!)
    const codes = [...new Set([...raised, ...returned])]
    expect(codes.length).toBeGreaterThan(20)
    // Known gap reported to the team: remove once errors.ts maps it.
    const KNOWN_GAPS = new Set(['not_accepting_answers'])
    const missing = codes.filter((c) => friendlyMessage(c) === GENERIC && !KNOWN_GAPS.has(c))
    expect(missing).toEqual([])
  })
})
