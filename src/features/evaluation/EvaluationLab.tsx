import { useState } from 'react'
import { Activity, Play, ShieldCheck } from 'lucide-react'
import { suggestWorkOrder } from '../../domain/extract'
import type { ConfigPack } from '../../domain/schema'
import { classifyIntent } from '../voice/intent'

type Props = { pack: ConfigPack }
type Outcome = { name: string; passed: boolean; detail: string; duration: number }
const cases = [
  { input: 'Create a work order for this issue', expected: 'create-work-order' },
  { input: 'Search the manual for the filter replacement steps', expected: 'search-manual' },
  { input: 'Please read the details back to me', expected: 'read-back' },
  { input: 'Cancel this and discard it', expected: 'cancel' },
]
function percentile(values: number[], p: number) { const sorted = [...values].sort((a, b) => a - b); return sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)]! : 0 }

export function EvaluationLab({ pack }: Props) {
  const [running, setRunning] = useState(false)
  const [results, setResults] = useState<Outcome[]>([])
  const [error, setError] = useState('')
  const run = async () => {
    setRunning(true); setError(''); setResults([])
    const next: Outcome[] = []
    try {
      for (const item of cases) {
        const start = performance.now()
        const route = await classifyIntent(item.input, pack)
        const duration = performance.now() - start
        next.push({ name: item.input, passed: route.id === item.expected, detail: `Expected ${item.expected}; routed ${route.id} (cosine ${route.similarity.toFixed(3)})`, duration })
        setResults([...next])
      }
      const start = performance.now()
      const draft = suggestWorkOrder('AHU-12 has a blocked filter and smoke near the motor.', pack)
      const duration = performance.now() - start
      const passed = draft.assetId === 'AHU-12' && draft.severity === 'critical' && !!draft.faultType
      next.push({ name: 'Structured field and safety rule', passed, detail: `Asset ${draft.assetId ?? 'missing'}; fault ${draft.faultType ?? 'missing'}; severity ${draft.severity}`, duration })
      setResults(next)
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)) }
    finally { setRunning(false) }
  }
  const timings = results.map((item) => item.duration)
  const accuracy = results.length ? results.filter((item) => item.passed).length / results.length : undefined
  return <div className="page-content feature-page"><div className="page-heading-row"><div><div className="eyebrow"><span className="eyebrow-dot" /> LOCAL QUALITY CHECKS</div><h1>Evaluation lab<span className="heading-comma">.</span></h1><p className="page-subtitle">Run a small repeatable check against the active pack and browser models.</p></div><button className="primary-button" disabled={running} onClick={() => void run()}><Play size={15} /> {running ? 'Running locally…' : 'Run evaluation'}</button></div>
    <section className="feature-card"><div className="section-heading"><div><h2><Activity size={17} /> Measured results</h2><p>Intent checks use MiniLM embeddings. The rule check uses the active pack. No sample result is shown before a run.</p></div></div><div className="metric-row"><div className="metric-card"><span>Cases completed</span><strong>{results.length}</strong></div><div className="metric-card"><span>Pass rate</span><strong>{accuracy === undefined ? '—' : `${(accuracy * 100).toFixed(0)}%`}</strong></div><div className="metric-card"><span>Median latency</span><strong>{timings.length ? `${percentile(timings, .5).toFixed(1)} ms` : '—'}</strong></div><div className="metric-card"><span>p95 latency</span><strong>{timings.length ? `${percentile(timings, .95).toFixed(1)} ms` : '—'}</strong></div></div>{error && <p className="error-message" role="alert">{error}</p>}{results.length > 0 && <div className="record-list">{results.map((item) => <article className="trace-row" key={item.name}><span className={item.passed ? 'check-circle' : 'severity-tag severity-high'}>{item.passed ? '✓' : '!'}</span><div className="trace-main"><strong>{item.name}</strong><span>{item.detail}</span><small>{item.duration.toFixed(1)} ms · {item.passed ? 'pass' : 'review'}</small></div></article>)}</div>}</section>
    <div className="readiness-row"><div className="readiness-main"><div className="readiness-icon"><ShieldCheck size={17} /></div><div><strong>Evaluation limits</strong><p>These are a few hand-authored checks, not a representative accuracy claim. Speech WER is not measured because no labeled audio set is bundled.</p></div></div></div>
  </div>
}
