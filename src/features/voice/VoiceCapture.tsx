import { useEffect, useRef, useState } from 'react'
import { AudioLines, LoaderCircle, Mic, MicOff, Square } from 'lucide-react'
import { localModels } from '../../ml/client'

type CaptureStatus = 'idle' | 'recording' | 'processing'
type Props = { onTranscript: (text: string) => void }

function toMono(buffer: AudioBuffer) {
  const frames = buffer.length
  const result = new Float32Array(frames)
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const samples = buffer.getChannelData(channel)
    for (let i = 0; i < frames; i++) result[i] += samples[i]! / buffer.numberOfChannels
  }
  return { audio: result, sampleRate: buffer.sampleRate }
}

export function VoiceCapture({ onTranscript }: Props) {
  const [status, setStatus] = useState<CaptureStatus>('idle')
  const [handsFree, setHandsFree] = useState(false)
  const [message, setMessage] = useState('Audio is processed on this device. No browser speech-recognition service is used.')
  const [progress, setProgress] = useState('')
  const recorder = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const chunks = useRef<Blob[]>([])
  const silenceTimer = useRef<number | undefined>(undefined)
  const audioContext = useRef<AudioContext | null>(null)
  const analyser = useRef<AnalyserNode | null>(null)
  const frame = useRef<number | undefined>(undefined)

  useEffect(() => () => {
    recorder.current?.stop()
    stream.current?.getTracks().forEach((track) => track.stop())
    if (silenceTimer.current) window.clearTimeout(silenceTimer.current)
    if (frame.current) cancelAnimationFrame(frame.current)
    void audioContext.current?.close()
  }, [])

  const stop = () => {
    if (recorder.current && recorder.current.state !== 'inactive') recorder.current.stop()
    setStatus('processing')
    setMessage('Preparing private, on-device transcription…')
  }

  const begin = async () => {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setMessage('Microphone recording is not supported here. Use the text field below instead.')
      return
    }
    try {
      chunks.current = []
      const media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } })
      stream.current = media
      const ctx = new AudioContext()
      audioContext.current = ctx
      const source = ctx.createMediaStreamSource(media)
      const meter = ctx.createAnalyser()
      meter.fftSize = 512
      source.connect(meter)
      analyser.current = meter
      const input = new Uint8Array(meter.fftSize)
      let quietSince = 0
      const watch = () => {
        if (recorder.current?.state !== 'recording') return
        meter.getByteTimeDomainData(input)
        let energy = 0
        for (const value of input) energy += ((value - 128) / 128) ** 2
        const rms = Math.sqrt(energy / input.length)
        if (rms < 0.018) {
          if (!quietSince) quietSince = performance.now()
          if (handsFree && performance.now() - quietSince > 1700) { stop(); return }
        } else quietSince = 0
        frame.current = requestAnimationFrame(watch)
      }
      const next = new MediaRecorder(media)
      recorder.current = next
      next.ondataavailable = (event) => { if (event.data.size) chunks.current.push(event.data) }
      next.onstop = async () => {
        media.getTracks().forEach((track) => track.stop())
        await ctx.close()
        try {
          const blob = new Blob(chunks.current, { type: next.mimeType || 'audio/webm' })
          const decoded = await new AudioContext().decodeAudioData(await blob.arrayBuffer())
          const { audio, sampleRate } = toMono(decoded)
          setProgress('Running local voice activity detection…')
          const vad = await localModels.run({ id: crypto.randomUUID(), type: 'vad', audio: audio.slice(), sampleRate }, (event) => {
            if (event.type === 'progress') setProgress(event.status)
          }) as { segments: Array<{ start: number; end: number }> }
          if (vad.segments.length === 0) throw new Error('No speech was detected. Try recording again or enter the words as text.')
          const model: 'onnx-community/whisper-base' | 'onnx-community/whisper-tiny' = (navigator as Navigator & { deviceMemory?: number }).deviceMemory && (navigator as Navigator & { deviceMemory?: number }).deviceMemory! <= 4 ? 'onnx-community/whisper-tiny' : 'onnx-community/whisper-base'
          setProgress('Downloading or loading Whisper locally. This may take time the first time.')
          const result = await localModels.run({ id: crypto.randomUUID(), type: 'transcribe', audio, sampleRate, model }, (event) => {
            if (event.type === 'progress') setProgress(event.total ? event.status + ' ' + Math.round(100 * (event.loaded ?? 0) / event.total) + '%' : event.status)
          }) as { text?: string } | string
          const text = typeof result === 'string' ? result : result.text ?? ''
          if (!text.trim()) throw new Error('The local model returned an empty transcript. You can still enter the finding as text.')
          onTranscript(text.trim())
          setMessage('Transcript added. Review and edit it before saving anything.')
        } catch (error) {
          setMessage(error instanceof Error ? error.message : String(error))
        } finally {
          setProgress('')
          setStatus('idle')
        }
      }
      next.start(250)
      setStatus('recording')
      setMessage(handsFree ? 'Hands free is on. Recording stops after 1.7 seconds of quiet.' : 'Recording. Press stop when you are done.')
      frame.current = requestAnimationFrame(watch)
      if (!handsFree) {
        silenceTimer.current = window.setTimeout(() => setMessage('Recording continues until you press stop. Audio remains in this browser.'), 30000)
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Microphone access was denied. Enter your finding as text.')
      setStatus('idle')
    }
  }

  return <section className="voice-capture" aria-label="Local voice capture">
    <div className="voice-controls">
      <button className={status === 'recording' ? 'danger-button' : 'primary-button'} onClick={() => status === 'recording' ? stop() : void begin()} disabled={status === 'processing'}>
        {status === 'recording' ? <><Square size={15} /> Stop recording</> : status === 'processing' ? <><LoaderCircle size={15} className="spin" /> Processing</> : <><Mic size={16} /> Push to talk</>}
      </button>
      <label className="switch-label"><input type="checkbox" checked={handsFree} disabled={status !== 'idle'} onChange={(event) => setHandsFree(event.target.checked)} /> Hands free</label>
      {status === 'recording' && <span className="recording-indicator"><span /> Recording locally</span>}
    </div>
    <div className="waveform" aria-hidden="true"><AudioLines size={18} /> <span>{status === 'recording' ? 'Listening on device' : progress || 'Voice model loads only when you use voice'}</span></div>
    <p className="inline-note" role="status">{message}</p>
  </section>
}
