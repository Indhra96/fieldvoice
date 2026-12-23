/// <reference lib="webworker" />
import { env, pipeline } from '@huggingface/transformers'
import * as ort from 'onnxruntime-web'
import type { ModelCommand, ModelEvent } from './protocol'

const scope = self as DedicatedWorkerGlobalScope
env.allowLocalModels = false
env.allowRemoteModels = true
env.useBrowserCache = true
if (env.backends.onnx.wasm) env.backends.onnx.wasm.numThreads = 1

type Pipeline = (input: unknown, options?: Record<string, unknown>) => Promise<unknown>
const models = new Map<string, Promise<Pipeline>>()
let vadSession: Promise<ort.InferenceSession> | undefined
let vadState = new Float32Array(256)

function emit(event: ModelEvent) { scope.postMessage(event) }
function progress(id: string, task: string, item: Record<string, unknown>) {
  const loaded = Number(item.loaded ?? item.progress ?? 0)
  const total = Number(item.total ?? 0)
  emit({ id, type: 'progress', task, status: String(item.status ?? 'loading'), loaded: Number.isFinite(loaded) ? loaded : undefined, total: Number.isFinite(total) ? total : undefined, backend: ort.env.webgpu ? 'WebGPU or WASM' : 'WASM' })
}

const pipelineBackends = new Map<string, 'WebGPU' | 'WASM'>()
async function getPipeline(task: string, model: string): Promise<Pipeline> {
  const key = task + ':' + model
  let pending = models.get(key)
  if (!pending) {
    const progressCallback = (item: Record<string, unknown>) => {
      for (const [requestId, active] of activeLoads) if (active === key) progress(requestId, task, item)
    }
    pending = (async () => {
      if ('gpu' in navigator) {
        try {
          const gpu = await pipeline(task as never, model, { device: 'webgpu', dtype: 'q4', progress_callback: progressCallback } as never) as unknown as Pipeline
          pipelineBackends.set(key, 'WebGPU')
          return gpu
        } catch { /* WebGPU can be present but unsupported by this model/device. */ }
      }
      const wasm = await pipeline(task as never, model, { device: 'wasm', dtype: 'q8', progress_callback: progressCallback } as never) as unknown as Pipeline
      pipelineBackends.set(key, 'WASM')
      return wasm
    })()
    models.set(key, pending)
    pending.catch(() => models.delete(key))
  }
  return pending
}
const activeLoads = new Map<string, string>()

function resample(input: Float32Array, from: number, to: number): Float32Array {
  if (from === to) return input
  const length = Math.floor(input.length * to / from)
  const output = new Float32Array(length)
  const ratio = from / to
  for (let i = 0; i < length; i++) {
    const source = i * ratio
    const left = Math.floor(source)
    const amount = source - left
    output[i] = (input[left] ?? 0) * (1 - amount) + (input[Math.min(left + 1, input.length - 1)] ?? 0) * amount
  }
  return output
}

async function getVadSession(id: string) {
  if (!vadSession) {
    const url = 'https://huggingface.co/onnx-community/silero-vad/resolve/main/onnx/model_quantized.onnx'
    vadSession = (async () => {
      emit({ id, type: 'progress', task: 'vad', status: 'Downloading Silero VAD' })
      const cache = await caches.open('fieldvoice-models-v1')
      const cached = await cache.match(url)
      let bytes: ArrayBuffer
      if (cached) bytes = await cached.arrayBuffer()
      else {
        const response = await fetch(url, { mode: 'cors' })
        if (!response.ok) throw new Error('Silero VAD download failed (' + response.status + ').')
        bytes = await response.arrayBuffer()
        await cache.put(url, new Response(bytes.slice(0), { headers: { 'Content-Type': 'application/octet-stream' } }))
      }
      return ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] })
    })()
    vadSession.catch(() => { vadSession = undefined })
  }
  return vadSession
}

async function detectVoice(id: string, audio: Float32Array, sampleRate: number) {
  const session = await getVadSession(id)
  const samples = resample(audio, sampleRate, 16000)
  const context = 64
  const windows: Array<{ start: number; end: number; probability: number }> = []
  const probabilities: number[] = []
  for (let offset = 0; offset + 512 <= samples.length; offset += 512) {
    const block = new Float32Array(576)
    block.set(samples.subarray(Math.max(0, offset - context), offset), Math.max(0, context - offset))
    block.set(samples.subarray(offset, offset + 512), context)
    const input = new ort.Tensor('float32', block, [1, 576])
    const state = new ort.Tensor('float32', vadState, [2, 1, 128])
    const sr = new ort.Tensor('int64', BigInt64Array.of(16000n), [])
    const output = await session.run({ input, state, sr })
    const probability = Number(output.output?.data[0] ?? 0)
    vadState = Float32Array.from(output.stateN?.data as Iterable<number> ?? vadState)
    probabilities.push(probability)
    if (probability >= 0.5) windows.push({ start: offset / 16000, end: (offset + 512) / 16000, probability })
  }
  const segments: Array<{ start: number; end: number }> = []
  for (const window of windows) {
    const prior = segments[segments.length - 1]
    if (prior && window.start - prior.end < 0.4) prior.end = window.end
    else segments.push({ start: window.start, end: window.end })
  }
  return { segments, probabilities }
}

async function run(command: ModelCommand) {
  const { id } = command
  try {
    let result: unknown
    const task = command.type
    if (command.type === 'transcribe') {
      activeLoads.set(id, 'automatic-speech-recognition:' + command.model)
      const transcriber = await getPipeline('automatic-speech-recognition', command.model)
      const audio = resample(command.audio, command.sampleRate, 16000)
      result = await transcriber(audio, { sampling_rate: 16000, return_timestamps: false })
      activeLoads.delete(id)
    } else if (command.type === 'embed') {
      const key = 'feature-extraction:Xenova/all-MiniLM-L6-v2'
      activeLoads.set(id, key)
      const model = await getPipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2')
      const vectors = await model(command.texts, { pooling: 'mean', normalize: true }) as { tolist?: () => number[][] }
      result = vectors.tolist ? vectors.tolist() : vectors
      activeLoads.delete(id)
    } else if (command.type === 'entities') {
      activeLoads.set(id, 'token-classification:Xenova/bert-base-NER')
      const model = await getPipeline('token-classification', 'Xenova/bert-base-NER')
      result = await model(command.text, { aggregation_strategy: 'simple' })
      activeLoads.delete(id)
    } else if (command.type === 'vad') {
      result = await detectVoice(id, command.audio, command.sampleRate)
    } else {
      const { KokoroTTS } = await import('kokoro-js')
      emit({ id, type: 'progress', task: 'speak', status: 'Loading local speech model' })
      const voice = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'wasm', progress_callback: (item: Record<string, unknown>) => progress(id, 'speak', item) })
      const audio = await voice.generate(command.text)
      result = { audio: audio.audio, sampleRate: audio.sampling_rate }
    }
    emit({ id, type: 'result', task, result, backend: command.type === 'vad' || command.type === 'speak' ? 'WASM' : pipelineBackends.get(command.type === 'transcribe' ? 'automatic-speech-recognition:' + command.model : command.type === 'embed' ? 'feature-extraction:Xenova/all-MiniLM-L6-v2' : 'token-classification:Xenova/bert-base-NER') })
  } catch (error) {
    activeLoads.delete(id)
    emit({ id, type: 'error', task: command.type, error: error instanceof Error ? error.message : String(error) })
  }
}

scope.addEventListener('message', (event: MessageEvent<ModelCommand>) => { void run(event.data) })
