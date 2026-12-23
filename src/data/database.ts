import Dexie, { type EntityTable } from 'dexie'
import type { ConfigPack, Manual, ManualChunk, PipelineTrace, WorkOrder } from '../domain/schema'

class FieldVoiceDatabase extends Dexie {
  workOrders!: EntityTable<WorkOrder, 'id'>
  manuals!: EntityTable<Manual, 'id'>
  manualChunks!: EntityTable<ManualChunk, 'id'>
  traces!: EntityTable<PipelineTrace, 'id'>
  packs!: EntityTable<ConfigPack, 'id'>

  constructor() {
    super('fieldvoice-local')
    this.version(1).stores({
      workOrders: 'id, status, severity, assetId, faultType, createdAt, completedAt',
      manuals: 'id, title, importedAt',
      manualChunks: 'id, manualId, section',
      traces: 'id, createdAt, action',
      packs: 'id, name',
    })
  }
}

export const db = new FieldVoiceDatabase()

export async function saveTrace(trace: PipelineTrace) {
  await db.traces.put(trace)
}

export async function clearLocalData() {
  await db.transaction('rw', db.workOrders, db.manuals, db.manualChunks, db.traces, db.packs, async () => {
    await Promise.all([db.workOrders.clear(), db.manuals.clear(), db.manualChunks.clear(), db.traces.clear(), db.packs.clear()])
  })
}
