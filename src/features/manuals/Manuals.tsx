import { useEffect, useMemo, useState } from 'react'
import { liveQuery } from 'dexie'
import { BookOpenText, FileText, LoaderCircle, Search, Trash2, Upload } from 'lucide-react'
import { db } from '../../data/database'
import type { Manual, ManualChunk } from '../../domain/schema'
import { localModels } from '../../ml/client'
import { bm25, cosineSimilarity, splitIntoChunks } from './search'
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist'

GlobalWorkerOptions.workerSrc = pdfWorker
type Hit = { manual: Manual; chunk: ManualChunk; score: number; lexical: number; semantic: number }
function asVectors(value: unknown): number[][] {
  if (Array.isArray(value)) return value as number[][]
  if (value && typeof value === 'object' && 'tolist' in value) return (value as { tolist: () => number[][] }).tolist()
  return []
}
async function extractFile(file: File): Promise<string> {
  const maxSize = 40 * 1024 * 1024
  if (file.size > maxSize) throw new Error('This file is larger than 40 MB. Split it into smaller manuals before importing.')
  if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
    const pdf = await getDocument({ data: await file.arrayBuffer() }).promise
    const pages: string[] = []
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber)
      const content = await page.getTextContent()
      const line = content.items.map((item) => 'str' in item ? item.str : '').filter(Boolean).join(' ')
      pages.push('## Page ' + pageNumber + '\n' + line)
    }
    return pages.join('\n\n')
  }
  if (/\.(md|markdown|txt)$/i.test(file.name) || file.type.startsWith('text/')) return Array.from(await file.text()).filter((character) => {
    const code = character.charCodeAt(0)
    return code !== 0 && !(code >= 1 && code <= 8) && code !== 11 && code !== 12 && !(code >= 14 && code <= 31)
  }).join('')
  throw new Error('Import PDF, Markdown, or plain text files only.')
}

export function Manuals({ initialQuery = '' }: { initialQuery?: string }) {
  const [manuals, setManuals] = useState<Manual[]>([])
  const [chunks, setChunks] = useState<ManualChunk[]>([])
  const [query, setQuery] = useState(initialQuery)
  const [hits, setHits] = useState<Hit[]>([])
  const [notice, setNotice] = useState('Imported text stays in this browser. Search uses exact passages; it does not invent an answer.')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState('')
  const [semantic, setSemantic] = useState(true)
  useEffect(() => {
    const manualsSub = liveQuery(() => db.manuals.orderBy('importedAt').reverse().toArray()).subscribe(setManuals)
    const chunksSub = liveQuery(() => db.manualChunks.toArray()).subscribe(setChunks)
    return () => { manualsSub.unsubscribe(); chunksSub.unsubscribe() }
  }, [])
  useEffect(() => { if (initialQuery) setQuery(initialQuery) }, [initialQuery])

  const byId = useMemo(() => new Map(manuals.map((manual) => [manual.id, manual])), [manuals])

  const importFiles = async (files: FileList | null) => {
    if (!files?.length) return
    const importStarted = performance.now()
    setBusy(true); setNotice(''); setProgress('Reading selected file on device…')
    try {
      for (const file of Array.from(files)) {
        const text = await extractFile(file)
        if (!text.trim()) throw new Error(file.name + ' has no extractable text. Scanned image PDFs need OCR, which is not included yet.')
        const manual: Manual = { id: crypto.randomUUID(), title: file.name.replace(/\.[^.]+$/, ''), fileName: file.name, mimeType: file.type, text, importedAt: Date.now(), size: file.size }
        const pieces = splitIntoChunks(text).map((piece): ManualChunk => ({ id: crypto.randomUUID(), manualId: manual.id, section: piece.section, text: piece.text, terms: {} }))
        setProgress('Indexing ' + file.name + ' locally…')
        let indexed = pieces
        try {
          const vectors = asVectors(await localModels.run({ id: crypto.randomUUID(), type: 'embed', texts: pieces.map((piece) => piece.text) }, (event) => {
            if (event.type === 'progress') setProgress(event.status)
          }))
          indexed = pieces.map((piece, index) => ({ ...piece, vector: vectors[index] }))
          setSemantic(true)
        } catch (error) {
          setSemantic(false)
          setNotice('Text imported. Semantic model unavailable; keyword search is available. ' + (error instanceof Error ? error.message : String(error)))
        }
        await db.transaction('rw', db.manuals, db.manualChunks, async () => { await db.manuals.add(manual); await db.manualChunks.bulkAdd(indexed) })
        await db.traces.add({ id: crypto.randomUUID(), createdAt: Date.now(), action: 'import-manual', input: file.name, stages: [{ name: 'import, extraction and indexing', durationMs: performance.now() - importStarted }], output: pieces.length + ' chunks indexed' })
      }
      if (!notice) setNotice('Imported and indexed locally. Search results quote stored passages from your files.')
    } catch (error) { setNotice(error instanceof Error ? error.message : String(error)) }
    finally { setProgress(''); setBusy(false) }
  }

  const search = async () => {
    if (!query.trim()) return
    const searchStarted = performance.now()
    setBusy(true); setProgress('Searching local manual index…'); setHits([])
    try {
      const lexical = bm25(query, chunks)
      let queryVector: number[] | undefined
      if (semantic && chunks.some((chunk) => chunk.vector)) {
        try {
          const value = asVectors(await localModels.run({ id: crypto.randomUUID(), type: 'embed', texts: [query] }, (event) => { if (event.type === 'progress') setProgress(event.status) }))
          queryVector = value[0]
        } catch { setSemantic(false) }
      }
      const maxLexical = lexical[0]?.score || 1
      const lexicalById = new Map(lexical.map((item) => [item.chunk.id, item.score / maxLexical]))
      const results: Hit[] = chunks.map((chunk) => {
        const manual = byId.get(chunk.manualId)
        const wordScore = lexicalById.get(chunk.id) ?? 0
        const vectorScore = queryVector && chunk.vector ? cosineSimilarity(queryVector, chunk.vector) : 0
        return { manual: manual!, chunk, lexical: wordScore, semantic: vectorScore, score: queryVector && chunk.vector ? (wordScore * 0.4 + Math.max(0, vectorScore) * 0.6) : wordScore }
      }).filter((hit) => hit.manual && (hit.lexical > 0 || hit.semantic > 0.2)).sort((a, b) => b.score - a.score).slice(0, 8)
      setHits(results)
      const trace = { id: crypto.randomUUID(), createdAt: Date.now(), action: 'search-manual', input: query, stages: [{ name: 'local hybrid retrieval', durationMs: performance.now() - searchStarted }], output: results.length ? results.length + ' quoted passages' : 'no relevant passage' }
      await db.traces.add(trace)
      setNotice(results.length ? 'Showing source passages ranked from your local library. Check the quoted procedure before acting.' : 'Nothing relevant was found in the imported manuals. No answer was generated.')
    } finally { setProgress(''); setBusy(false) }
  }

  const removeManual = async (manual: Manual) => {
    await db.transaction('rw', db.manuals, db.manualChunks, async () => { await db.manuals.delete(manual.id); await db.manualChunks.where('manualId').equals(manual.id).delete() })
    setHits((current) => current.filter((hit) => hit.manual.id !== manual.id))
  }

  return <div className="page-content feature-page"><div className="page-heading-row"><div><div className="eyebrow"><span className="eyebrow-dot" /> LOCAL DOCUMENTS</div><h1>Manual library<span className="heading-comma">.</span></h1><p className="page-subtitle">Import your procedure files and search passages stored only on this device.</p></div><label className="primary-button upload-button"><Upload size={15} /> Import files<input type="file" accept=".pdf,.md,.markdown,.txt,application/pdf,text/markdown,text/plain" multiple disabled={busy} onChange={(event) => { void importFiles(event.target.files); event.currentTarget.value = '' }} /></label></div>
    <section className="feature-card"><div className="search-row"><label className="sr-only" htmlFor="manual-search">Search manuals</label><Search size={17} /><input id="manual-search" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') void search() }} placeholder="Search a procedure or fault…" /><button className="primary-button" disabled={busy || !query.trim() || chunks.length === 0} onClick={() => void search()}>{busy ? <><LoaderCircle size={15} className="spin" /> Working</> : 'Search locally'}</button></div><div className="search-options"><span>{semantic ? 'Hybrid keyword + local embedding search' : 'Keyword search'} · no generated answers</span>{progress && <span role="status">{progress}</span>}</div><p className="inline-note" role="status">{notice}</p></section>
    {hits.length > 0 && <section className="feature-card"><div className="section-heading"><div><h2>Source passages</h2><p>Open the document section to read surrounding text.</p></div></div><div className="record-list">{hits.map((hit) => <article className="passage-card" key={hit.chunk.id}><div className="record-title"><h3><FileText size={15} /> {hit.manual.title}</h3><span>{hit.chunk.section}</span></div><blockquote>{hit.chunk.text}</blockquote><small>Keyword {hit.lexical.toFixed(2)} · semantic {hit.semantic.toFixed(2)}</small></article>)}</div></section>}
    <section className="feature-card"><div className="section-heading"><div><h2>Imported manuals</h2><p>{manuals.length} file{manuals.length === 1 ? '' : 's'} · {chunks.length} indexed passages</p></div></div>{!manuals.length ? <div className="inline-empty"><BookOpenText size={21} /><strong>Your local library is empty</strong><span>Import PDF, Markdown, or text. Scanned-image PDFs do not contain searchable text.</span></div> : <div className="manual-list">{manuals.map((manual) => <article key={manual.id}><div><strong>{manual.title}</strong><span>{manual.fileName} · {(manual.size / 1024).toFixed(0)} KB · {new Date(manual.importedAt).toLocaleDateString()}</span></div><button className="icon-button" aria-label={'Remove ' + manual.title} onClick={() => void removeManual(manual)}><Trash2 size={16} /></button></article>)}</div>}</section>
  </div>
}
