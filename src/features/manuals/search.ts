import type { ManualChunk } from '../../domain/schema'

export function splitIntoChunks(text: string, maxChars = 900, overlap = 120): Array<{ section: string; text: string }> {
  const withHeadingBreaks = text.replace(/^#{1,4}\s.*$/gm, (heading) => '\n\n' + heading + '\n\n')
  const paragraphs = withHeadingBreaks.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  const output: Array<{ section: string; text: string }> = []
  let section = 'Document'
  let buffer = ''
  for (const paragraph of paragraphs) {
    if (/^#{1,4}\s|^\d+(?:\.\d+)*\s+/.test(paragraph)) {
      if (buffer.trim()) output.push({ section, text: buffer })
      buffer = ''
      section = paragraph.replace(/^#{1,4}\s*/, '')
      continue
    }
    const next = buffer ? buffer + '\n\n' + paragraph : paragraph
    if (next.length > maxChars && buffer) {
      output.push({ section, text: buffer })
      buffer = buffer.slice(-overlap) + '\n\n' + paragraph
    } else buffer = next
  }
  if (buffer.trim()) output.push({ section, text: buffer })
  return output
}

export function tokenize(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}]+(?:[-'][\p{L}\p{N}]+)*/gu) ?? []
}

export function bm25(query: string, chunks: ManualChunk[]): Array<{ chunk: ManualChunk; score: number }> {
  const q = tokenize(query)
  if (!q.length || !chunks.length) return []
  const docs = chunks.map((chunk) => tokenize(chunk.text))
  const avgLength = docs.reduce((n, d) => n + d.length, 0) / docs.length || 1
  const df = new Map(q.map((term) => [term, docs.filter((doc) => doc.includes(term)).length]))
  return chunks.map((chunk, i) => {
    const doc = docs[i]!
    let score = 0
    for (const term of new Set(q)) {
      const tf = doc.filter((token) => token === term).length
      const idf = Math.log(1 + (chunks.length - (df.get(term) ?? 0) + 0.5) / ((df.get(term) ?? 0) + 0.5))
      score += idf * (tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * doc.length / avgLength))
    }
    return { chunk, score }
  }).filter((item) => item.score > 0).sort((a, b) => b.score - a.score)
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0
  let dot = 0, aNorm = 0, bNorm = 0
  for (let i = 0; i < a.length; i++) { dot += a[i]! * b[i]!; aNorm += a[i]! ** 2; bNorm += b[i]! ** 2 }
  return aNorm && bNorm ? dot / Math.sqrt(aNorm * bNorm) : 0
}
