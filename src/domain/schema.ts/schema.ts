import { z } from 'zod'

export const SeveritySchema = z.enum(['low', 'normal', 'high', 'critical'])
export const WorkOrderSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(3),
  description: z.string().min(3),
  assetId: z.string().optional(),
  faultType: z.string().optional(),
  severity: SeveritySchema,
  status: z.enum(['open', 'in-progress', 'complete']),
  sourceText: z.string(),
  corrections: z.number().int().nonnegative().default(0),
  createdAt: z.number(),
  startedAt: z.number(),
  completedAt: z.number().optional(),
})
export type WorkOrder = z.infer<typeof WorkOrderSchema>

export const ManualSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  fileName: z.string().min(1),
  mimeType: z.string(),
  text: z.string().min(1),
  importedAt: z.number(),
  size: z.number().nonnegative(),
})
export type Manual = z.infer<typeof ManualSchema>

export const ManualChunkSchema = z.object({
  id: z.string(),
  manualId: z.string(),
  section: z.string(),
  text: z.string(),
  terms: z.record(z.string(), z.number()),
  vector: z.array(z.number()).optional(),
})
export type ManualChunk = z.infer<typeof ManualChunkSchema>

export const TraceSchema = z.object({
  id: z.string(),
  createdAt: z.number(),
  action: z.string(),
  input: z.string(),
  stages: z.array(z.object({ name: z.string(), durationMs: z.number(), confidence: z.number().optional(), error: z.string().optional() })),
  output: z.string(),
})
export type PipelineTrace = z.infer<typeof TraceSchema>

export const ConfigPackSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  version: z.string().min(1),
  description: z.string(),
  vocabulary: z.array(z.string()),
  intents: z.array(z.object({ id: z.string(), examples: z.array(z.string()).min(1) })),
  requiredFields: z.array(z.string()),
  faultTypes: z.array(z.string()),
  severityRules: z.array(z.object({ phrase: z.string(), severity: SeveritySchema })),
})
export type ConfigPack = z.infer<typeof ConfigPackSchema>

export const FindingSchema = z.object({
  field: z.string(), value: z.string(), confidence: z.number().min(0).max(1), start: z.number(), end: z.number(),
})
export type Finding = z.infer<typeof FindingSchema>
