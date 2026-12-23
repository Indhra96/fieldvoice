import { cosineSimilarity } from '../manuals/search'
import type { ConfigPack } from '../../domain/schema'
import { localModels } from '../../ml/client'

export type RoutedIntent = { id: string | 'unknown'; similarity: number; needsClarification: boolean }
function vectorsFrom(value: unknown): number[][] {
  if (Array.isArray(value)) return value as number[][]
  if (value && typeof value === 'object' && 'tolist' in value) return (value as { tolist: () => number[][] }).tolist()
  return []
}

export async function classifyIntent(text: string, pack: ConfigPack): Promise<RoutedIntent> {
  const examples = pack.intents.flatMap((intent) => intent.examples.map((example) => ({ id: intent.id, example })))
  const embeddings = vectorsFrom(await localModels.run({ id: crypto.randomUUID(), type: 'embed', texts: [text, ...examples.map((item) => item.example)] }, () => undefined))
  const input = embeddings[0]
  if (!input) return { id: 'unknown', similarity: 0, needsClarification: true }
  const scores = new Map<string, number>()
  examples.forEach((item, index) => {
    const score = cosineSimilarity(input, embeddings[index + 1] ?? [])
    scores.set(item.id, Math.max(scores.get(item.id) ?? -1, score))
  })
  const winner = [...scores].sort((a, b) => b[1] - a[1])[0]
  const threshold = 0.54
  return !winner || winner[1] < threshold
    ? { id: 'unknown', similarity: winner?.[1] ?? 0, needsClarification: true }
    : { id: winner[0] as RoutedIntent['id'], similarity: winner[1], needsClarification: false }
}
