import { useEffect, useMemo, useState } from 'react'
import { liveQuery } from 'dexie'
import { Activity, ArrowUpRight, FileCheck2, Gauge, ShieldCheck } from 'lucide-react'
import { db } from '../../data/database'
import type { WorkOrder } from '../../domain/schema'

export function Dashboard({ onStart }: { onStart: () => void }) {
  const [rows, setRows] = useState<WorkOrder[]>([])
  useEffect(() => {
    const subscription = liveQuery(() => db.workOrders.toArray()).subscribe(setRows)
    return () => subscription.unsubscribe()
  }, [])
  const data = useMemo(() => {
    const active = rows.filter((item) => item.status !== 'complete')
    const bySeverity = ['critical', 'high', 'normal', 'low'].map((severity) => ({ name: severity, count: active.filter((row) => row.severity === severity).length }))
    const byFault = Object.entries(rows.reduce<Record<string, number>>((result, row) => { const key = row.faultType || 'Unclassified'; result[key] = (result[key] ?? 0) + 1; return result }, {})).sort((a, b) => b[1] - a[1]).slice(0, 5)
    const completed = rows.filter((row) => row.completedAt)
    const correctionRate = rows.length ? rows.reduce((sum, row) => sum + row.corrections, 0) / rows.length : 0
    const averageMinutes = completed.length ? completed.reduce((sum, row) => sum + ((row.completedAt ?? row.createdAt) - row.createdAt) / 60000, 0) / completed.length : undefined
    return { open: active.length, complete: completed.length, bySeverity, byFault, correctionRate, averageMinutes }
  }, [rows])
  return <div className="page-content feature-page">
    <div className="page-heading-row"><div><div className="eyebrow"><span className="eyebrow-dot" /> PRIVATE FIELD WORKSPACE</div><h1>Good morning, Indhra<span className="heading-comma">.</span></h1><p className="page-subtitle">Operations metrics are calculated from records saved on this device.</p></div><button className="primary-button" onClick={onStart}><FileCheck2 size={15} /> New work order <ArrowUpRight size={14} /></button></div>
    <div className="metric-row"><div className="metric-card"><span>Open work orders</span><strong>{data.open}</strong></div><div className="metric-card"><span>Completed</span><strong>{data.complete}</strong></div><div className="metric-card"><span>Corrections per order</span><strong>{rows.length ? data.correctionRate.toFixed(2) : '—'}</strong></div><div className="metric-card"><span>Avg. completion time</span><strong>{data.averageMinutes === undefined ? '—' : Math.round(data.averageMinutes) + ' min'}</strong></div></div>
    {rows.length ? <div className="dashboard-grid"><section className="feature-card"><div className="section-heading"><div><h2>Open by severity</h2><p>Counts from saved work orders.</p></div></div><div className="chart-list">{data.bySeverity.map((item) => <div className="chart-row" key={item.name}><span>{item.name}</span><div className="chart-track"><i className={'chart-fill severity-' + item.name} style={{ width: (data.open ? Math.max(item.count / data.open * 100, item.count ? 5 : 0) : 0) + '%' }} /></div><strong>{item.count}</strong></div>)}</div></section><section className="feature-card"><div className="section-heading"><div><h2>Faults logged</h2><p>Most frequent categories in saved records.</p></div></div>{data.byFault.length ? <div className="chart-list">{data.byFault.map(([name, count]) => <div className="chart-row" key={name}><span>{name}</span><div className="chart-track"><i className="chart-fill" style={{ width: (count / Math.max(...data.byFault.map((item) => item[1])) * 100) + '%' }} /></div><strong>{count}</strong></div>)}</div> : <p className="inline-empty">No fault categories have been recorded yet.</p>}</section></div> : <div className="inline-empty dashboard-empty"><Gauge size={24} /><strong>Your dashboard is waiting for real records</strong><span>No sample metrics are shown. Save a work order to calculate your local operations view.</span><button className="secondary-button" onClick={onStart}>Create a work order</button></div>}
    <section className="readiness-row"><div className="readiness-main"><div className="readiness-icon"><ShieldCheck size={17} /></div><div><strong>Private by design</strong><p>Records, metrics, and model inputs stay in this browser.</p></div></div><div className="readiness-checks"><span><span className="check-circle">✓</span> Indexed locally</span><span><span className="check-circle">✓</span> No account</span><span><span className="check-circle">✓</span> No analytics</span></div></section>
  </div>
}

export function ActivityPage() {
  const [traces, setTraces] = useState<Array<{ id: string; createdAt: number; action: string; input: string; output: string; stages: Array<{ name: string; durationMs: number; confidence?: number; error?: string }> }>>([])
  useEffect(() => {
    const subscription = liveQuery(() => db.traces.orderBy('createdAt').reverse().toArray()).subscribe(setTraces)
    return () => subscription.unsubscribe()
  }, [])
  return <div className="page-content feature-page"><div className="page-heading-row"><div><div className="eyebrow"><span className="eyebrow-dot" /> LOCAL HISTORY</div><h1>Activity<span className="heading-comma">.</span></h1><p className="page-subtitle">Recent changes and pipeline traces stored on this device.</p></div><button className="secondary-button" disabled={!traces.length} onClick={() => { const url = URL.createObjectURL(new Blob([JSON.stringify(traces, null, 2)], { type: 'application/json' })); const link = document.createElement('a'); link.href = url; link.download = 'fieldvoice-traces.json'; link.click(); URL.revokeObjectURL(url) }}><Activity size={15} /> Export traces</button></div>
    {!traces.length ? <div className="inline-empty"><Activity size={23} /><strong>No activity recorded yet</strong><span>Work order saves, manual searches, and corrections create a local trail.</span></div> : <section className="feature-card record-list">{traces.map((trace) => <article className="trace-row" key={trace.id}><div className="trace-time">{new Date(trace.createdAt).toLocaleString()}</div><div className="trace-main"><strong>{trace.action.replaceAll('-', ' ')}</strong><span>{trace.input}</span><small>{trace.output}</small><ul>{trace.stages.map((stage, index) => <li key={stage.name + index}>{stage.name}: {stage.durationMs.toFixed(1)} ms{stage.confidence !== undefined ? ' · confidence ' + Math.round(stage.confidence * 100) + '%' : ''}{stage.error ? ' · ' + stage.error : ''}</li>)}</ul></div></article>)}</section>}
  </div>
}
