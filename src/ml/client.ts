import type { ModelCommand, ModelEvent } from './protocol'

type Listener = (event: ModelEvent) => void
class LocalModelClient {
  private worker: Worker | undefined
  private listeners = new Map<string, Listener>()
  private getWorker() {
    if (!this.worker) {
      this.worker = new Worker(new URL('./model.worker.ts', import.meta.url), { type: 'module' })
      this.worker.addEventListener('message', (event: MessageEvent<ModelEvent>) => this.listeners.get(event.data.id)?.(event.data))
    }
    return this.worker
  }
  run(command: ModelCommand, listener: Listener): Promise<unknown> {
    this.listeners.set(command.id, listener)
    return new Promise((resolve, reject) => {
      const worker = this.getWorker()
      const handle = (event: MessageEvent<ModelEvent>) => {
        const data = event.data
        if (data.id !== command.id) return
        if (data.type === 'result') { worker.removeEventListener('message', handle); this.listeners.delete(command.id); resolve(data.result) }
        else if (data.type === 'error') { worker.removeEventListener('message', handle); this.listeners.delete(command.id); reject(new Error(data.error)) }
      }
      worker.addEventListener('message', handle)
      worker.postMessage(command, command.type === 'transcribe' || command.type === 'vad' ? [command.audio.buffer] : [])
    })
  }
  stop() { this.worker?.terminate(); this.worker = undefined; this.listeners.clear() }
}
export const localModels = new LocalModelClient()
