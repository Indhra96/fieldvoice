import { useEffect, useMemo, useState } from 'react'
import { liveQuery } from 'dexie'
import { Download, FilePlus2, Printer, Volume2 } from 'lucide-react'
import { db } from '../../data/database'
import { suggestWorkOrder } from '../../domain/extract'
import { WorkOrderSchema, type ConfigPack, type Finding, type WorkOrder } from '../../domain/schema'
import { VoiceCapture } from '../voice/VoiceCapture'
import { classifyIntent, type RoutedIntent } from '../voice/intent'
import { localModels } from '../../ml/client'

function download(name: string, data: string, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}
function csv(rows: WorkOrder[]) {
  const fields: Array<keyof WorkOrder> = ['id', 'title', 'description', 'assetId', 'faultType', 'severity', 'status', 'sourceText', 'createdAt', 'completedAt']
  const escape = (value: unknown) => '"' + String(value ?? '').replaceAll('"', '""') + '"'
  return [fields.map(escape).join(','), ...rows.map((row) => fields.map((field) => escape(row[field])).join(','))].join('\n')
}

export function WorkOrders({ pack, onSearchManual }: { pack: ConfigPack; onSearchManual?: (query: string) => void }) {
  const [rows, setRows] = useState<WorkOrder[]>([])
  const [source, setSource] = useState('')
  const [draft, setDraft] = useState<ReturnType<typeof suggestWorkOrder> | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [copilotText, setCopilotText] = useState('')
  const [copilot, setCopilot] = useState<RoutedIntent | null>(null)
  const [copilotBusy, setCopilotBusy] = useState(false)
  const [entityHints, setEntityHints] = useState<Array<{ entity_group?: string; word?: string; score?: number }>>([])
  useEffect(() => {
    const subscription = liveQuery(() => db.workOrders.orderBy('createdAt').reverse().toArray()).subscribe(setRows)
    return () => subscription.unsubscribe()
  }, [])

  const stats = useMemo(() => ({ open: rows.filter((item) => item.status === 'open').length, active: rows.filter((item) => item.status === 'in-progress').length, critical: rows.filter((item) => item.severity === 'critical' && item.status !== 'complete').length }), [rows])

  const analyze = async () => {
    setError('')
    setBusy(true)
    try {
      setDraft(suggestWorkOrder(source, pack))
      try {
        const hints = await localModels.run({ id: crypto.randomUUID(), type: 'entities', text: source.trim() }, () => undefined)
        setEntityHints(Array.isArray(hints) ? hints as Array<{ entity_group?: string; word?: string; score?: number }> : [])
      } catch (reason) { setEntityHints([]); setError('Rule suggestions are ready. BERT entity hints could not load: ' + (reason instanceof Error ? reason.message : String(reason))) }
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)) }
    finally { setBusy(false) }
  }
  const askCopilot = async () => {
    if (!copilotText.trim()) return
    setCopilotBusy(true); setCopilot(null); setError('')
    const started = performance.now()
    try {
      const result = await classifyIntent(copilotText, pack)
      setCopilot(result)
      await db.traces.add({ id: crypto.randomUUID(), createdAt: Date.now(), action: 'route-copilot-intent', input: copilotText, stages: [{ name: 'MiniLM embedding similarity', durationMs: performance.now() - started }], output: result.needsClarification ? 'clarification requested' : result.id })
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)) }
    finally { setCopilotBusy(false) }
  }
  const performCopilotAction = () => {
    if (!copilot || copilot.needsClarification) return
    if (copilot.id === 'search-manual') onSearchManual?.(copilotText)
    else if (copilot.id === 'log-finding' || copilot.id === 'create-work-order') { setSource((current) => current ? current + '\n' + copilotText : copilotText); setDraft(null) }
    else if (copilot.id === 'cancel') { setSource(''); setDraft(null); setCopilotText(''); setCopilot(null) }
    else if (copilot.id === 'read-back' && rows[0]) readBack(rows[0])
    else if (copilot.id === 'correct-field') setError('Choose a field in a saved work order to edit it directly.')
  }
  const confirm = async () => {
    if (!draft) return
    const started = performance.now()
    const now = Date.now()
    const parsed = WorkOrderSchema.parse({ ...draft, id: crypto.randomUUID(), status: 'open', sourceText: source.trim(), corrections: 0, createdAt: now, startedAt: now })
    await db.workOrders.add(parsed)
    await db.traces.add({ id: crypto.randomUUID(), createdAt: now, action: 'create-work-order', input: source.trim(), stages: [{ name: 'local validation and save', durationMs: performance.now() - started }], output: parsed.id })
    setSource('')
    setDraft(null)
  }
  const update = async (row: WorkOrder, change: Partial<WorkOrder>) => {
    const started = performance.now()
    await db.workOrders.update(row.id, { ...change, corrections: row.corrections + 1 })
    await db.traces.add({ id: crypto.randomUUID(), createdAt: Date.now(), action: 'correct-work-order', input: row.id, stages: [{ name: 'local edit', durationMs: performance.now() - started }], output: Object.keys(change).join(', ') })
  }
  const readBack = async (row: WorkOrder) => {
    const text = [row.title, row.description, row.assetId && 'Asset ' + row.assetId, 'Severity ' + row.severity].filter(Boolean).join('. ')
    setError('Loading local speech…')
    try {
      const output = await localModels.run({ id: crypto.randomUUID(), type: 'speak', text }, () => undefined) as { audio: Float32Array; sampleRate: number }
      const context = new AudioContext()
      const buffer = context.createBuffer(1, output.audio.length, output.sampleRate)
      buffer.getChannelData(0).set(output.audio)
      const source = context.createBufferSource()
      source.buffer = buffer
      source.connect(context.destination)
      source.onended = () => { void context.close() }
      source.start()
      setError('Read aloud using the local speech model.')
    } catch (reason) {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel()
        window.speechSynthesis.speak(new SpeechSynthesisUtterance(text))
        setError('Local voice unavailable; using this browser’s built-in speech output. ' + (reason instanceof Error ? reason.message : String(reason)))
      } else setError('Speech output is not available in this browser.')
    }
  }
  const exportPdf = (row?: WorkOrder) => {
    const selected = row ? [row] : rows
    if (!selected.length) return
    const printWindow = window.open('', '_blank', 'noopener,noreferrer')
    if (!printWindow) { setError('Allow a new tab to open, then choose Save as PDF in the print dialog.'); return }
    const safe = (value: string) => value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!))
    printWindow.document.write('<!doctype html><meta charset="utf-8"><title>FieldVoice work orders</title><style>body{font:14px system-ui;margin:40px;color:#1d2820}article{page-break-after:always;border-bottom:1px solid #ddd;padding:0 0 24px;margin:0 0 24px}h1{font-size:24px}small{color:#555}</style>')
    for (const item of selected) printWindow.document.write('<article><small>' + safe(item.id) + ' · ' + new Date(item.createdAt).toLocaleString() + '</small><h1>' + safe(item.title) + '</h1><p>' + safe(item.description) + '</p><p>Asset: ' + safe(item.assetId ?? '—') + ' · Fault: ' + safe(item.faultType ?? '—') + ' · Severity: ' + safe(item.severity) + ' · Status: ' + safe(item.status) + '</p></article>')
    printWindow.document.close()
    printWindow.focus()
    printWindow.print()
  }
  const addTranscript = (text: string) => { setSource((current) => current ? current + '\n' + text : text); setDraft(null) }
  const findings: Finding[] = draft?.findings ?? []

  return <div className="page-content feature-page">
    <div className="page-heading-row"><div><div className="eyebrow"><span className="eyebrow-dot" /> FIELD RECORDS</div><h1>Work orders<span className="heading-comma">.</span></h1><p className="page-subtitle">Capture a finding, review the extracted fields, then confirm before it is saved.</p></div><div className="feature-actions"><button className="secondary-button" disabled={!rows.length} onClick={() => download('fieldvoice-work-orders.json', JSON.stringify(rows, null, 2), 'application/json')}><Download size={15} /> JSON</button><button className="secondary-button" disabled={!rows.length} onClick={() => download('fieldvoice-work-orders.csv', csv(rows), 'text/csv;charset=utf-8')}><Download size={15} /> CSV</button><button className="secondary-button" disabled={!rows.length} onClick={() => exportPdf()}><Printer size={15} /> PDF</button></div></div>
    <div className="metric-row"><div className="metric-card"><span>Open</span><strong>{stats.open}</strong></div><div className="metric-card"><span>In progress</span><strong>{stats.active}</strong></div><div className="metric-card"><span>Critical open</span><strong>{stats.critical}</strong></div></div>
    <section className="feature-card"><div className="section-heading"><div><h2>Local AI copilot</h2><p>MiniLM compares your request with the active pack’s intent examples. Review the route before it acts.</p></div></div><div className="search-row"><label className="sr-only" htmlFor="copilot-request">Tell the copilot what you need</label><input id="copilot-request" value={copilotText} onChange={(event) => { setCopilotText(event.target.value); setCopilot(null) }} onKeyDown={(event) => { if (event.key === 'Enter') void askCopilot() }} placeholder="Search a manual, log a finding, or read back the last order…" /><button className="primary-button" disabled={copilotBusy || !copilotText.trim()} onClick={() => void askCopilot()}>{copilotBusy ? 'Understanding locally…' : 'Route request'}</button></div>{copilot && <div className="review-panel" role="status"><strong>{copilot.needsClarification ? 'I need a clearer instruction.' : `Suggested route: ${copilot.id}`}</strong><p>{copilot.needsClarification ? 'Try “search the manual” or “create a work order”.' : `Embedding similarity ${copilot.similarity.toFixed(3)}. This is a similarity score, not a probability.`}</p>{!copilot.needsClarification && <button className="secondary-button" onClick={performCopilotAction}>Confirm and continue</button>}</div>}</section>
    <section className="feature-card work-form"><div className="section-heading"><div><h2><FilePlus2 size={17} /> New field finding</h2><p>Start with text or use private, on-device voice capture.</p></div></div>
      <VoiceCapture onTranscript={addTranscript} />
      <label className="field-label" htmlFor="finding-text">Finding</label><textarea id="finding-text" rows={4} value={source} onChange={(event) => { setSource(event.target.value); setDraft(null); setEntityHints([]) }} placeholder="Example: AHU-12 has a blocked filter and airflow is below spec at 220 CFM. The unit is still running." />
      <div className="form-actions"><button className="primary-button" disabled={!source.trim() || busy} onClick={() => void analyze()}>{busy ? 'Loading local extraction model…' : 'Suggest fields from text'}</button>{draft && <button className="secondary-button" onClick={() => { setSource(''); setDraft(null); setEntityHints([]) }}>Discard draft</button>}</div>
      {error && <p className="error-message" role="alert">{error}</p>}
      {draft && <section className="review-panel" aria-label="Review work order before saving"><div className="review-heading"><h3>Review before saving</h3><span>Nothing is saved until you confirm.</span></div><label className="field-label">Title<input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label><label className="field-label">Description<textarea rows={3} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label><div className="two-fields"><label className="field-label">Asset ID<input value={draft.assetId ?? ''} onChange={(event) => setDraft({ ...draft, assetId: event.target.value || undefined })} /></label><label className="field-label">Fault type<input value={draft.faultType ?? ''} onChange={(event) => setDraft({ ...draft, faultType: event.target.value || undefined })} /></label></div><label className="field-label">Severity<select value={draft.severity} onChange={(event) => setDraft({ ...draft, severity: event.target.value as WorkOrder['severity'] })}>{['low', 'normal', 'high', 'critical'].map((value) => <option key={value}>{value}</option>)}</select></label>
        {entityHints.length > 0 && <div className="field-evidence"><strong>BERT entity hints for review</strong>{entityHints.map((item, index) => <span key={(item.entity_group ?? '') + (item.word ?? '') + index}><b>{item.entity_group ?? 'Entity'}</b> “{item.word ?? ''}” · model score {item.score?.toFixed(2) ?? '—'}</span>)}</div>}
        <div className="field-evidence"><strong>Exact rule matches</strong>{findings.length ? findings.map((item, index) => <span key={item.field + index}><b>{item.field}</b> “{source.slice(item.start, item.end)}” · matched source span</span>) : <span>No supported fields matched. Review the text and fill any fields yourself.</span>}</div><button className="primary-button" onClick={() => void confirm()}>Confirm and save locally</button>
      </section>}
    </section>
    <section className="feature-card"><div className="section-heading"><div><h2>Saved work orders</h2><p>Stored in this browser only.</p></div></div>{!rows.length ? <div className="inline-empty">No work orders saved yet. Create one above.</div> : <div className="record-list">{rows.map((row) => <article className="record-card" key={row.id}><div className="record-title"><div><h3>{row.title}</h3><span>{row.id.slice(0, 8)} · {new Date(row.createdAt).toLocaleString()}</span></div><span className={'severity-tag severity-' + row.severity}>{row.severity}</span></div><p>{row.description}</p><div className="record-meta"><span>Asset: {row.assetId || '—'}</span><span>Fault: {row.faultType || '—'}</span><span>Status: {row.status}</span><span>Corrections: {row.corrections}</span></div><div className="record-actions"><select aria-label={'Status for ' + row.title} value={row.status} onChange={(event) => void update(row, { status: event.target.value as WorkOrder['status'], completedAt: event.target.value === 'complete' ? Date.now() : undefined })}><option value="open">Open</option><option value="in-progress">In progress</option><option value="complete">Complete</option></select><button className="secondary-button" onClick={() => readBack(row)}><Volume2 size={14} /> Read back</button><button className="secondary-button" onClick={() => exportPdf(row)}><Printer size={14} /> PDF</button></div></article>)}</div>}</section>
  </div>
}
