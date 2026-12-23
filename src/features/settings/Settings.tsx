import { useEffect, useMemo, useState } from 'react'
import { Download, HardDrive, PackageCheck, ShieldCheck, Trash2, Upload } from 'lucide-react'
import { db, clearLocalData } from '../../data/database'
import { ConfigPackSchema, type ConfigPack } from '../../domain/schema'
import { shippedPacks } from '../../packs/defaults'

type Props = { active: ConfigPack; onSelect: (pack: ConfigPack) => void }
function saveFile(name: string, value: string, type: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([value], { type }))
  link.download = name
  link.click()
  URL.revokeObjectURL(link.href)
}

export function Settings({ active, onSelect }: Props) {
  const [savedPacks, setSavedPacks] = useState<ConfigPack[]>([])
  const [message, setMessage] = useState('')
  const [editor, setEditor] = useState('')
  const [storage, setStorage] = useState<{ usage?: number; quota?: number }>({})
  const [counts, setCounts] = useState({ orders: 0, manuals: 0, traces: 0 })
  const packs = useMemo(() => [...shippedPacks, ...savedPacks.filter((item) => !shippedPacks.some((shipped) => shipped.id === item.id))], [savedPacks])
  useEffect(() => {
    let alive = true
    void db.packs.toArray().then((value) => { if (alive) setSavedPacks(value) })
    void Promise.all([db.workOrders.count(), db.manuals.count(), db.traces.count()]).then(([orders, manuals, traces]) => { if (alive) setCounts({ orders, manuals, traces }) })
    void navigator.storage?.estimate().then((value) => { if (alive) setStorage({ usage: value.usage, quota: value.quota }) })
    return () => { alive = false }
  }, [savedPacks.length, active.id])
  const validateEditor = async () => {
    try {
      const pack = ConfigPackSchema.parse(JSON.parse(editor))
      await db.packs.put(pack)
      onSelect(pack)
      setSavedPacks((current) => [...current.filter((item) => item.id !== pack.id), pack])
      setMessage(pack.name + ' saved and activated. JSON validation passed.')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Pack JSON is not valid.') }
  }
  const importPack = async (file?: File) => {
    if (!file) return
    try {
      const pack = ConfigPackSchema.parse(JSON.parse(await file.text()))
      await db.packs.put(pack)
      setSavedPacks((current) => [...current.filter((item) => item.id !== pack.id), pack])
      onSelect(pack)
      setMessage(pack.name + ' imported, validated, and activated.')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not import this pack.') }
  }
  const exportAll = async () => {
    const [orders, manuals, traces] = await Promise.all([db.workOrders.toArray(), db.manuals.toArray(), db.traces.toArray()])
    saveFile('fieldvoice-local-export.json', JSON.stringify({ exportedAt: new Date().toISOString(), orders, manuals, traces, packs: savedPacks }, null, 2), 'application/json')
  }
  const clear = async () => {
    if (!window.confirm('Permanently delete all work orders, manuals, traces, and custom packs from this browser? This cannot be undone.')) return
    await clearLocalData()
    localStorage.removeItem('fieldvoice-pack')
    setSavedPacks([])
    setCounts({ orders: 0, manuals: 0, traces: 0 })
    onSelect(shippedPacks[0]!)
    setMessage('Local FieldVoice data was deleted from this browser.')
  }
  const editCurrent = () => setEditor(JSON.stringify(active, null, 2))

  return <div className="page-content feature-page"><div className="page-heading-row"><div><div className="eyebrow"><span className="eyebrow-dot" /> DEVICE SETTINGS</div><h1>Settings<span className="heading-comma">.</span></h1><p className="page-subtitle">Choose the local vocabulary and manage data on this device.</p></div></div>
    <section className="feature-card"><div className="section-heading"><div><h2><PackageCheck size={17} /> Customer configuration pack</h2><p>Packs are validated JSON. Switching changes field vocabulary and extraction rules.</p></div></div><label className="field-label">Active pack<select value={active.id} onChange={(event) => { const selected = packs.find((pack) => pack.id === event.target.value); if (selected) { onSelect(selected); setMessage(selected.name + ' is active.') } }}>{packs.map((pack) => <option key={pack.id} value={pack.id}>{pack.name}</option>)}</select></label><p className="inline-note">{active.description} · {active.faultTypes.length} fault terms · {active.vocabulary.length} vocabulary terms</p>
      <div className="feature-actions"><button className="secondary-button" onClick={() => saveFile(active.id + '-pack.json', JSON.stringify(active, null, 2), 'application/json')}><Download size={14} /> Export active pack</button><label className="secondary-button upload-button"><Upload size={14} /> Import pack<input type="file" accept="application/json,.json" onChange={(event) => { void importPack(event.target.files?.[0]); event.currentTarget.value = '' }} /></label><button className="secondary-button" onClick={editCurrent}>Edit pack JSON</button></div>
      {editor && <div className="pack-editor"><label className="field-label" htmlFor="pack-json">Validated pack JSON</label><textarea id="pack-json" rows={16} spellCheck={false} value={editor} onChange={(event) => setEditor(event.target.value)} /><div className="form-actions"><button className="primary-button" onClick={() => void validateEditor()}>Validate, save, and activate</button><button className="secondary-button" onClick={() => setEditor('')}>Close editor</button></div></div>}
    </section>
    <section className="feature-card"><div className="section-heading"><div><h2><HardDrive size={17} /> Local storage</h2><p>IndexedDB and model cache remain on this device.</p></div></div><div className="metric-row settings-counts"><div className="metric-card"><span>Work orders</span><strong>{counts.orders}</strong></div><div className="metric-card"><span>Manuals</span><strong>{counts.manuals}</strong></div><div className="metric-card"><span>Traces</span><strong>{counts.traces}</strong></div><div className="metric-card"><span>Estimated app data</span><strong>{storage.usage ? (storage.usage / 1024 / 1024).toFixed(1) + ' MB' : 'Not reported'}</strong></div></div><div className="feature-actions"><button className="secondary-button" onClick={() => void exportAll()}><Download size={14} /> Export local data</button><button className="danger-outline" onClick={() => void clear()}><Trash2 size={14} /> Delete local data</button></div></section>
    <section className="feature-card"><div className="section-heading"><div><h2>On-device models</h2><p>Weights are downloaded only when you use a feature and are never committed to GitHub.</p></div></div><div className="model-list"><article><strong>Whisper base / tiny</strong><span>Speech to text · Apache-2.0 weights · onnx-community/whisper-base and onnx-community/whisper-tiny</span></article><article><strong>Silero VAD</strong><span>Voice segmentation · MIT · onnx-community/silero-vad</span></article><article><strong>MiniLM L6 v2</strong><span>Intent similarity and manual embeddings · Apache-2.0 · Xenova/all-MiniLM-L6-v2</span></article><article><strong>BERT NER</strong><span>Entity recognition · MIT · Xenova/bert-base-NER</span></article><article><strong>Kokoro 82M</strong><span>Speech output · Apache-2.0 · onnx-community/Kokoro-82M-v1.0-ONNX; local speech synthesis is the fallback.</span></article></div><p className="inline-note">Models run in a Web Worker with WASM. First use requires internet access for that model’s download. Subsequent offline availability depends on this browser retaining its model cache.</p></section>
    <section className="readiness-row"><div className="readiness-main"><div className="readiness-icon"><ShieldCheck size={17} /></div><div><strong>Privacy boundary</strong><p>No account, server, API key, or analytics is used.</p></div></div><div className="readiness-checks"><span>Only model files are fetched remotely</span><span>User files remain local</span></div></section>
    {message && <p className="inline-note" role="status">{message}</p>}
  </div>
}
