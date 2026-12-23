import { describe, expect, it } from 'vitest'
import { bm25, cosineSimilarity, splitIntoChunks } from './search'

describe('manual retrieval', () => {
  it('chunks content and preserves section headings', () => {
    const chunks = splitIntoChunks('# Safety\nDisconnect power before servicing.\n\n## Filter\nReplace the air filter.')
    expect(chunks.length).toBeGreaterThan(0)
    expect(chunks.some((chunk) => chunk.section.includes('Safety'))).toBe(true)
  })
  it('ranks an exact keyword passage above unrelated content', () => {
    const chunks = [
      { id: 'a', manualId: 'm', section: 'Filter', text: 'Replace the blocked air filter.', terms: {} },
      { id: 'b', manualId: 'm', section: 'Power', text: 'Inspect the electrical panel voltage.', terms: {} },
    ]
    expect(bm25('blocked air filter', chunks)[0]?.chunk.id).toBe('a')
  })
  it('returns normalized-vector similarity', () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1)
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0)
  })
})
