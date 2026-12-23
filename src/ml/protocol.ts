export type ModelCommand =
  | { id: string; type: 'transcribe'; audio: Float32Array; sampleRate: number; model: 'onnx-community/whisper-base' | 'onnx-community/whisper-tiny' }
  | { id: string; type: 'embed'; texts: string[] }
  | { id: string; type: 'entities'; text: string }
  | { id: string; type: 'vad'; audio: Float32Array; sampleRate: number }
  | { id: string; type: 'speak'; text: string }

export type ModelEvent =
  | { id: string; type: 'progress'; task: string; status: string; loaded?: number; total?: number; backend?: string }
  | { id: string; type: 'result'; task: string; result: unknown; backend?: string }
  | { id: string; type: 'error'; task: string; error: string }
