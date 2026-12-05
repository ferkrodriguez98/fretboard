// Motor de práctica: un único reloj (el del AudioContext) agenda notas y clicks
// del metrónomo con anticipación ("lookahead scheduler"). La UI se entera de
// cada paso recién cuando ese paso efectivamente suena, así que la nota
// resaltada, el sonido y el click no se pueden desfasar entre sí.
//
// Los cambios de parámetros (tonalidad, escala, rango, BPM, subdivisión, etc.)
// no reinician el reloj: el BPM se aplica al paso siguiente y los cambios de
// secuencia o subdivisión se aplican en el próximo tiempo del metrónomo.

import { midiToFrequency, type InstrumentKind } from "./music"

export interface EngineParams {
  sequence: number[]
  bpm: number
  subdivision: number
  noteVolume: number
  clickVolume: number
  kind: InstrumentKind
}

export interface StepEvent {
  /** Nota que está sonando (MIDI), o null si no hay */
  note: number | null
  /** Próxima nota que va a sonar (MIDI), o null */
  next: number | null
  /** Índice dentro de la secuencia */
  index: number
  /** Contador de tiempos (negras) desde que arrancó */
  beat: number
  /** true si este paso cae en un tiempo del metrónomo */
  onBeat: boolean
}

interface QueuedStep extends StepEvent {
  time: number
}

const LOOKAHEAD_MS = 25
const SCHEDULE_AHEAD = 0.12
const START_DELAY = 0.08

export class PracticeEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private params: EngineParams
  private running = false

  private timer: ReturnType<typeof setInterval> | null = null
  private raf: number | null = null

  // Estado del reloj
  private nextTime = 0
  private stepInBeat = 0
  private beat = 0
  private index = 0
  private activeSubdivision = 1
  private pendingRestart = false
  private activeSequence: number[] = []
  private queue: QueuedStep[] = []
  /** Sonidos agendados (para poder cortarlos al frenar) */
  private voices: { src: AudioScheduledSourceNode; gain: GainNode; time: number }[] = []

  private bufferCache = new Map<string, AudioBuffer>()

  onStep: ((e: StepEvent) => void) | null = null

  constructor(params: EngineParams) {
    this.params = params
    this.activeSubdivision = params.subdivision
  }

  get isRunning() {
    return this.running
  }

  /** Actualiza parámetros sin cortar el reloj. */
  update(next: Partial<EngineParams>) {
    const prev = this.params
    this.params = { ...prev, ...next }
    if (next.sequence && !sameSequence(prev.sequence, next.sequence)) {
      // Arrancar la nueva secuencia desde el principio, en el próximo tiempo
      this.pendingRestart = true
    }
    if (next.kind && next.kind !== prev.kind) this.bufferCache.clear()
  }

  private ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === "closed") {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.ctx = new Ctor({ latencyHint: "interactive" })
      this.master = this.ctx.createGain()
      this.master.gain.value = 0.9
      const comp = this.ctx.createDynamicsCompressor()
      comp.threshold.value = -10
      comp.ratio.value = 4
      this.master.connect(comp)
      comp.connect(this.ctx.destination)
    }
    if (this.ctx.state === "suspended") void this.ctx.resume()
    return this.ctx
  }

  start() {
    if (this.running) return
    const ctx = this.ensureContext()
    this.running = true
    this.nextTime = ctx.currentTime + START_DELAY
    this.stepInBeat = 0
    this.beat = 0
    this.index = 0
    this.activeSubdivision = this.params.subdivision
    this.pendingRestart = false
    this.activeSequence = this.params.sequence
    this.queue = []
    this.voices = []
    this.tick()
    this.timer = setInterval(() => this.tick(), LOOKAHEAD_MS)
    this.raf = requestAnimationFrame(this.draw)
  }

  stop() {
    if (!this.running) return
    this.running = false
    if (this.timer) clearInterval(this.timer)
    if (this.raf !== null) cancelAnimationFrame(this.raf)
    this.timer = null
    this.raf = null
    this.queue = []
    if (this.ctx) {
      const t = this.ctx.currentTime
      for (const v of this.voices) {
        try {
          if (v.time > t) {
            v.src.stop()
          } else {
            v.gain.gain.cancelScheduledValues(t)
            v.gain.gain.setTargetAtTime(0, t, 0.02)
          }
        } catch {
          // ya terminado
        }
      }
    }
    this.voices = []
  }

  dispose() {
    this.stop()
    this.onStep = null
    if (this.ctx && this.ctx.state !== "closed") void this.ctx.close()
    this.ctx = null
  }

  /** Toca una nota suelta ahora (click en el diapasón). */
  preview(midi: number) {
    const ctx = this.ensureContext()
    this.playNote(midi, ctx.currentTime + 0.01, 1.6, false)
  }

  // -------------------------------------------------------------------------

  private tick() {
    const ctx = this.ctx
    if (!ctx || !this.running) return
    while (this.nextTime < ctx.currentTime + SCHEDULE_AHEAD) {
      this.scheduleStep()
    }
  }

  private scheduleStep() {
    const p = this.params
    const time = this.nextTime

    // Los cambios estructurales se aplican sólo al comienzo de un tiempo,
    // así el metrónomo nunca pierde la cuadratura.
    if (this.stepInBeat === 0) {
      this.activeSubdivision = Math.max(1, p.subdivision)
      if (this.pendingRestart) {
        this.activeSequence = p.sequence
        this.index = 0
        this.pendingRestart = false
      }
    }

    const sub = this.activeSubdivision
    const stepDur = 60 / p.bpm / sub
    const seq = this.activeSequence
    const len = seq.length
    const idx = len ? this.index % len : 0
    const note = len ? seq[idx] : null
    const next = len ? seq[(idx + 1) % len] : null
    const onBeat = this.stepInBeat === 0

    if (onBeat && p.clickVolume > 0) this.playClick(time, this.beat % 4 === 0)
    if (note !== null) this.playNote(note, time, Math.max(stepDur, 0.08), true)

    this.queue.push({ time, note, next, index: idx, beat: this.beat, onBeat })

    // Olvidar sonidos que ya terminaron
    if (this.voices.length > 64) this.voices = this.voices.filter((v) => v.time > time - 3)

    // Avanzar
    this.nextTime += stepDur
    this.index = len ? (idx + 1) % len : 0
    this.stepInBeat += 1
    if (this.stepInBeat >= sub) {
      this.stepInBeat = 0
      this.beat += 1
    }
  }

  private draw = () => {
    if (!this.running || !this.ctx) return
    const ctx = this.ctx
    // Compensar la latencia de salida para que lo visual coincida con lo audible
    const latency = (ctx.outputLatency || 0) + (ctx.baseLatency || 0)
    const audible = ctx.currentTime - latency
    let latest: QueuedStep | null = null
    while (this.queue.length && this.queue[0].time <= audible) {
      latest = this.queue.shift()!
    }
    if (latest && this.onStep) this.onStep(latest)
    this.raf = requestAnimationFrame(this.draw)
  }

  // -------------------------------------------------------------------------
  // Síntesis

  private playClick(time: number, accent: boolean) {
    const ctx = this.ctx!
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = "sine"
    osc.frequency.setValueAtTime(accent ? 1760 : 1320, time)
    const vol = this.params.clickVolume * (accent ? 0.9 : 0.65)
    gain.gain.setValueAtTime(0, time)
    gain.gain.linearRampToValueAtTime(vol, time + 0.001)
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.045)
    osc.connect(gain)
    gain.connect(this.master!)
    osc.start(time)
    osc.stop(time + 0.06)
    this.voices.push({ src: osc, gain, time })
  }

  /**
   * Cuerda pulsada (Karplus-Strong). El timbre cambia según el tipo de instrumento.
   * Si `mute` es true, la nota se apaga al terminar el paso (como al apagar con la mano).
   */
  private playNote(midi: number, time: number, duration: number, mute: boolean) {
    const ctx = this.ctx!
    const vol = this.params.noteVolume
    if (vol <= 0) return
    const { buffer, rate } = this.getPluck(midi)
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.playbackRate.value = rate
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(vol, time)
    src.connect(gain)
    gain.connect(this.master!)
    src.start(time)
    if (mute) {
      const end = time + duration
      const release = Math.max(time, end - 0.01)
      gain.gain.setValueAtTime(vol, release)
      gain.gain.setTargetAtTime(0, release, 0.015)
      src.stop(end + 0.15)
    } else {
      src.stop(time + buffer.duration / rate)
    }
    if (mute) this.voices.push({ src, gain, time })
  }

  private getPluck(midi: number): { buffer: AudioBuffer; rate: number } {
    const ctx = this.ctx!
    const kind = this.params.kind
    const freq = midiToFrequency(midi)
    const sr = ctx.sampleRate
    const N = Math.max(2, Math.floor(sr / freq - 0.5))
    // El promedio de dos muestras agrega medio sample de retardo
    const actual = sr / (N + 0.5)
    const rate = freq / actual
    const key = `${kind}:${N}`
    let buffer = this.bufferCache.get(key)
    if (!buffer) {
      buffer = synthPluck(ctx, N, actual, kind)
      this.bufferCache.set(key, buffer)
    }
    return { buffer, rate }
  }
}

const VOICES: Record<InstrumentKind, { seconds: number; brightness: number; t60: number; body: number }> = {
  // brightness: 0 = oscuro, 1 = brillante. t60: segundos hasta apagarse (aprox.)
  bass: { seconds: 2.5, brightness: 0.25, t60: 2.4, body: 0.35 },
  guitar: { seconds: 2.5, brightness: 0.6, t60: 2.2, body: 0.1 },
  ukulele: { seconds: 1.5, brightness: 0.7, t60: 1.0, body: 0 },
  mandolin: { seconds: 1.5, brightness: 0.85, t60: 1.1, body: 0 },
  banjo: { seconds: 1.4, brightness: 0.95, t60: 0.8, body: 0 },
}

function synthPluck(ctx: AudioContext, N: number, freq: number, kind: InstrumentKind): AudioBuffer {
  const v = VOICES[kind]
  const sr = ctx.sampleRate
  const length = Math.floor(sr * v.seconds)
  const buffer = ctx.createBuffer(1, length, sr)
  const out = buffer.getChannelData(0)

  // Excitación: ruido suavizado (más suavizado = sonido más oscuro / dedo; menos = púa)
  const smoothing = 1 - v.brightness * 0.9
  const delay = new Float32Array(N)
  let lp = 0
  for (let i = 0; i < N; i++) {
    lp = lp + (1 - smoothing) * ((Math.random() * 2 - 1) - lp)
    delay[i] = lp
  }
  // Quitar DC de la excitación
  let mean = 0
  for (let i = 0; i < N; i++) mean += delay[i]
  mean /= N
  let peak = 0
  for (let i = 0; i < N; i++) {
    delay[i] -= mean
    peak = Math.max(peak, Math.abs(delay[i]))
  }
  if (peak > 0) for (let i = 0; i < N; i++) delay[i] /= peak

  // Pérdida por vuelta para lograr el T60 buscado
  const loopsPerSecond = freq
  const decay = Math.pow(0.001, 1 / (v.t60 * loopsPerSecond))

  let idx = 0
  let prev = delay[N - 1]
  for (let n = 0; n < length; n++) {
    const cur = delay[idx]
    const y = decay * 0.5 * (cur + prev)
    out[n] = cur
    prev = cur
    delay[idx] = y
    idx = idx + 1 === N ? 0 : idx + 1
  }

  // Un poco de fundamental para dar cuerpo (sobre todo en bajo)
  if (v.body > 0) {
    const w = (2 * Math.PI * freq) / sr
    const t60s = v.t60 * sr
    for (let n = 0; n < length; n++) {
      out[n] += v.body * Math.sin(w * n) * Math.pow(0.001, n / t60s)
    }
  }

  // Ataque suave de 2 ms para evitar clicks y normalización
  const attack = Math.floor(sr * 0.002)
  let max = 0
  for (let n = 0; n < length; n++) {
    if (n < attack) out[n] *= n / attack
    max = Math.max(max, Math.abs(out[n]))
  }
  const norm = max > 0 ? 0.5 / max : 1
  // Fade out final
  const fade = Math.floor(sr * 0.05)
  for (let n = 0; n < length; n++) {
    out[n] *= norm
    if (n > length - fade) out[n] *= (length - n) / fade
  }
  return buffer
}

function sameSequence(a: number[], b: number[]) {
  if (a === b) return true
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}
