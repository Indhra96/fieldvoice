import { describe, expect, it } from 'vitest'
import { extractFindings, inferSeverity, suggestWorkOrder } from './extract'
import { shippedPacks } from '../packs/defaults'
import { ConfigPackSchema, WorkOrderSchema } from './schema'

describe('field extraction', () => {
  const pack = shippedPacks[0]!
  it('returns exact source spans for asset, reading, and fault rules', () => {
    const source = 'AHU-12 has a blocked filter at 220 CFM.'
    const result = extractFindings(source, pack)
    expect(result.map((item) => source.slice(item.start, item.end))).toEqual(['AHU-12', 'blocked filter', '220 CFM'])
    expect(result.map((item) => item.field)).toContain('faultType')
  })
  it('applies configured safety phrase severity', () => {
    expect(inferSeverity('There is smoke by the condenser.', pack)).toBe('critical')
  })
  it('creates a valid reviewable record suggestion', () => {
    const suggestion = suggestWorkOrder('AHU-12 has a blocked filter and smoke.', pack)
    expect(WorkOrderSchema.safeParse({ ...suggestion, id: 'a', status: 'open', sourceText: suggestion.description, corrections: 0, createdAt: 1, startedAt: 1 }).success).toBe(true)
  })
  it('rejects a malformed customer pack', () => {
    expect(ConfigPackSchema.safeParse({ id: 'broken' }).success).toBe(false)
  })
})
