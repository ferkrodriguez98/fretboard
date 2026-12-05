"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Fretboard, { type LabelMode } from "@/components/Fretboard"
import { Field, Group, Segmented, Select, Slider } from "@/components/controls"
import { PracticeEngine, type StepEvent } from "@/lib/engine"
import {
  CHROMATIC_NOTES,
  INSTRUMENTS,
  PATTERNS,
  SCALES,
  SUBDIVISIONS,
  defaultRange,
  generateSequence,
  getAvailableNotes,
  getScale,
  getTuning,
  midiToNote,
} from "@/lib/music"

const STORAGE_KEY = "fretboard-settings-v2"
const BPM_MIN = 30
const BPM_MAX = 300
const FRET_OPTIONS = [12, 15, 24]

interface Settings {
  instrument: string
  tuning: string
  fretCount: number
  rootPc: number
  scale: string
  pattern: string
  range: [number, number] | null
  bpm: number
  subdivision: number
  noteVolume: number
  clickVolume: number
  labelMode: LabelMode
  showAll: boolean
}

const DEFAULTS: Settings = {
  instrument: "bass-4",
  tuning: "standard",
  fretCount: 12,
  rootPc: 0,
  scale: "ionian",
  pattern: "ascending",
  range: null,
  bpm: 80,
  subdivision: 1,
  noteVolume: 0.7,
  clickVolume: 0.5,
  labelMode: "notes",
  showAll: false,
}

const clampBpm = (v: number) => Math.round(Math.min(BPM_MAX, Math.max(BPM_MIN, v)))

export default function FretboardApp() {
  const [s, setS] = useState<Settings>(DEFAULTS)
  const [hydrated, setHydrated] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [step, setStep] = useState<StepEvent | null>(null)
  const [bpmText, setBpmText] = useState(String(DEFAULTS.bpm))
  const [optionsOpen, setOptionsOpen] = useState(false)
  const engineRef = useRef<PracticeEngine | null>(null)
  const taps = useRef<number[]>([])

  const set = useCallback(<K extends keyof Settings>(key: K, value: Settings[K]) => {
    setS((prev) => ({ ...prev, [key]: value }))
  }, [])

  // ---- Persistencia -------------------------------------------------------
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const saved = { ...DEFAULTS, ...JSON.parse(raw) } as Settings
        setS(saved)
        setBpmText(String(saved.bpm))
      }
    } catch {
      // ignorar
    }
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (!hydrated) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s))
    } catch {
      // ignorar
    }
  }, [s, hydrated])

  // ---- Datos derivados ----------------------------------------------------
  const { instrument, tuning } = getTuning(s.instrument, s.tuning)
  const scale = getScale(s.scale)

  const available = useMemo(
    () => getAvailableNotes(tuning.notes, s.rootPc, scale.intervals, s.fretCount),
    [tuning.notes, s.rootPc, scale.intervals, s.fretCount],
  )

  // El rango es derivado: si el guardado ya no es válido, se usa el de defecto.
  // Así nunca hay estados intermedios inválidos que reinicien la secuencia.
  const range = useMemo<[number, number] | null>(() => {
    const r = s.range
    if (r && r[0] < r[1] && available.includes(r[0]) && available.includes(r[1])) return r
    return defaultRange(available, s.rootPc)
  }, [s.range, available, s.rootPc])

  const sequence = useMemo(
    () => (range ? generateSequence(available, range[0], range[1], s.pattern) : []),
    [available, range, s.pattern],
  )

  // ---- Motor de audio -----------------------------------------------------
  useEffect(() => {
    const engine = new PracticeEngine({
      sequence: [],
      bpm: DEFAULTS.bpm,
      subdivision: 1,
      noteVolume: DEFAULTS.noteVolume,
      clickVolume: DEFAULTS.clickVolume,
      kind: "bass",
    })
    engine.onStep = (e) => setStep(e)
    engineRef.current = engine
    return () => engine.dispose()
  }, [])

  useEffect(() => {
    engineRef.current?.update({
      sequence,
      bpm: s.bpm,
      subdivision: s.subdivision,
      noteVolume: s.noteVolume,
      clickVolume: s.clickVolume,
      kind: instrument.kind,
    })
  }, [sequence, s.bpm, s.subdivision, s.noteVolume, s.clickVolume, instrument.kind])

  const togglePlay = useCallback(() => {
    const engine = engineRef.current
    if (!engine) return
    if (engine.isRunning) {
      engine.stop()
      setPlaying(false)
      setStep(null)
    } else {
      engine.start()
      setPlaying(true)
    }
  }, [])

  // Barra espaciadora = play/stop
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space") return
      const t = e.target as HTMLElement
      if (t && ["INPUT", "SELECT", "TEXTAREA", "BUTTON"].includes(t.tagName)) return
      e.preventDefault()
      togglePlay()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [togglePlay])

  // ---- Handlers -----------------------------------------------------------
  const changeInstrument = (key: string) => setS((p) => ({ ...p, instrument: key, tuning: "standard", range: null }))
  const changeTuning = (key: string) => setS((p) => ({ ...p, tuning: key, range: null }))
  const changeRoot = (pc: number) => setS((p) => ({ ...p, rootPc: pc, range: null }))

  const changeLow = (v: string) => {
    const lo = Number(v)
    const hi = range && range[1] > lo ? range[1] : available.find((m) => m > lo)
    if (hi !== undefined) set("range", [lo, hi])
  }
  const changeHigh = (v: string) => {
    const hi = Number(v)
    const lo = range && range[0] < hi ? range[0] : [...available].reverse().find((m) => m < hi)
    if (lo !== undefined) set("range", [lo, hi])
  }

  const commitBpm = (v: number) => {
    const b = clampBpm(v)
    set("bpm", b)
    setBpmText(String(b))
  }

  const tap = () => {
    const now = performance.now()
    const list = taps.current.filter((t) => now - t < 2500)
    list.push(now)
    taps.current = list.slice(-5)
    if (taps.current.length >= 2) {
      const ts = taps.current
      const avg = (ts[ts.length - 1] - ts[0]) / (ts.length - 1)
      commitBpm(60000 / avg)
    }
  }

  const previewNote = useCallback((midi: number) => engineRef.current?.preview(midi), [])

  const currentNote = playing ? (step?.note ?? null) : null
  const nextNote = playing ? (step?.next ?? null) : null
  const beatInBar = playing && step ? step.beat % 4 : -1

  // ---- UI -----------------------------------------------------------------
  const noteOptions = available.map((m) => ({ value: String(m), label: midiToNote(m) }))

  const details = (
    <div className="grid grid-cols-2 gap-x-4 gap-y-4 sm:flex sm:flex-wrap sm:items-end">
      <Group label="Tónica" className="col-span-2 sm:col-span-1">
        <div className="grid h-auto grid-cols-6 gap-0.5 rounded-md border border-[var(--line-strong)] bg-[var(--raised)] p-0.5 sm:flex sm:h-9">
          {CHROMATIC_NOTES.map((n, pc) => {
            const active = pc === s.rootPc
            return (
              <button
                key={n}
                type="button"
                aria-pressed={active}
                onClick={() => changeRoot(pc)}
                className={`h-8 rounded-[5px] text-sm transition-colors sm:h-auto sm:w-9 ${
                  active ? "bg-[var(--root)] font-semibold text-white" : "text-[var(--muted)] hover:text-[var(--text)]"
                }`}
              >
                {n}
              </button>
            )
          })}
        </div>
      </Group>

      <Field label="Escala" className="col-span-2 sm:w-56">
        <Select
          value={s.scale}
          onChange={(v) => set("scale", v)}
          options={Object.entries(SCALES).map(([k, sc]) => ({ value: k, label: sc.name, group: sc.group }))}
        />
      </Field>

      <Field label="Patrón" className="col-span-2 sm:w-44">
        <Select
          value={s.pattern}
          onChange={(v) => set("pattern", v)}
          options={Object.entries(PATTERNS).map(([k, p]) => ({ value: k, label: p.name }))}
        />
      </Field>

      <Group label="Rango">
        <div className="flex items-center gap-1.5">
          <Select
            ariaLabel="Nota más grave"
            className="w-[4.6rem] tabular"
            value={range ? String(range[0]) : ""}
            onChange={changeLow}
            options={noteOptions.slice(0, -1)}
          />
          <span className="text-[var(--faint)]">–</span>
          <Select
            ariaLabel="Nota más aguda"
            className="w-[4.6rem] tabular"
            value={range ? String(range[1]) : ""}
            onChange={changeHigh}
            options={noteOptions.slice(1)}
          />
        </div>
      </Group>

      <Group label="Trastes">
        <Segmented
          value={s.fretCount}
          onChange={(v) => set("fretCount", v)}
          options={FRET_OPTIONS.map((f) => ({ value: f, label: f }))}
        />
      </Group>

      <Group label="Mostrar">
        <Segmented
          value={s.labelMode}
          onChange={(v) => set("labelMode", v)}
          options={[
            { value: "notes", label: "Notas" },
            { value: "intervals", label: "Grados" },
          ]}
        />
      </Group>

      <Group label="Fuera de escala">
        <Segmented
          value={s.showAll ? "on" : "off"}
          onChange={(v) => set("showAll", v === "on")}
          options={[
            { value: "off", label: "Ocultas" },
            { value: "on", label: "Visibles" },
          ]}
        />
      </Group>

      <Field label="Vol. notas" className="sm:w-32">
        <div className="flex h-9 items-center">
          <Slider value={s.noteVolume} onChange={(v) => set("noteVolume", v)} ariaLabel="Volumen de las notas" />
        </div>
      </Field>

      <Field label="Metrónomo" className="sm:w-32">
        <div className="flex h-9 items-center">
          <Slider value={s.clickVolume} onChange={(v) => set("clickVolume", v)} ariaLabel="Volumen del metrónomo" />
        </div>
      </Field>
    </div>
  )

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[var(--ink)] text-[var(--text)]">
      {/* Encabezado */}
      <header className="flex flex-shrink-0 items-center gap-3 border-b border-[var(--line)] px-3 py-2.5 sm:px-6">
        <div className="mr-auto hidden items-baseline gap-2 min-[420px]:flex">
          <span className="text-[15px] font-semibold tracking-tight">Diapasón</span>
          <span className="hidden text-sm text-[var(--muted)] md:inline">
            {CHROMATIC_NOTES[s.rootPc]} {scale.name.toLowerCase()}
          </span>
        </div>
        <Select
          ariaLabel="Instrumento"
          className="flex-1 min-[420px]:w-[7.5rem] min-[420px]:flex-none sm:w-36"
          value={s.instrument}
          onChange={changeInstrument}
          options={Object.entries(INSTRUMENTS).map(([k, ins]) => ({ value: k, label: ins.name }))}
        />
        <Select
          ariaLabel="Afinación"
          className="flex-1 min-[420px]:w-[9rem] min-[420px]:flex-none sm:w-56"
          value={s.tuning in instrument.tunings ? s.tuning : Object.keys(instrument.tunings)[0]}
          onChange={changeTuning}
          options={Object.entries(instrument.tunings).map(([k, t]) => ({ value: k, label: t.name }))}
        />
      </header>

      {/* Diapasón */}
      <main className="flex min-h-0 flex-1 flex-col gap-2 px-2 py-3 sm:px-6 sm:py-5">
        <div className="min-h-0 flex-1">
        <Fretboard
          tuning={tuning.notes}
          kind={instrument.kind}
          fretCount={s.fretCount}
          rootPc={s.rootPc}
          intervals={scale.intervals}
          labelMode={s.labelMode}
          showAll={s.showAll}
          playing={currentNote}
          upcoming={nextNote}
          rangeLow={range?.[0] ?? null}
          rangeHigh={range?.[1] ?? null}
          onNoteClick={previewNote}
        />
        </div>
        <div className="hidden flex-shrink-0 items-center justify-center gap-5 text-xs text-[var(--muted)] wide:flex">
          <Legend color="var(--root)" label="Tónica" />
          <Legend color="#e9e3d6" label="Escala, dentro del rango" />
          <Legend color="#9b958a" label="Fuera del rango" />
          <Legend color="var(--accent)" label="Sonando" />
        </div>
      </main>

      {/* Panel de control */}
      <section className="relative flex-shrink-0 border-t border-[var(--line)] bg-[var(--panel)] px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6 wide:pb-5 wide:pt-4">
        {/* Transporte */}
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? "Detener" : "Reproducir"}
            title="Espacio"
            className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-md transition-colors ${
              playing ? "bg-[var(--accent)] text-[var(--ink)]" : "bg-[var(--text)] text-[var(--ink)] hover:bg-white"
            }`}
          >
            {playing ? (
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
                <rect x="1" y="1" width="12" height="12" rx="1" fill="currentColor" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
                <path d="M3 1.5v13l11-6.5z" fill="currentColor" />
              </svg>
            )}
          </button>

          <Group label="Tempo">
            <div className="flex h-9 items-stretch overflow-hidden rounded-md border border-[var(--line-strong)] bg-[var(--raised)]">
              <button
                type="button"
                aria-label="Bajar tempo"
                onClick={() => commitBpm(s.bpm - 1)}
                className="w-8 text-[var(--muted)] hover:text-[var(--text)]"
              >
                −
              </button>
              <input
                type="number"
                inputMode="numeric"
                aria-label="BPM"
                className="no-spin tabular w-12 bg-transparent text-center text-[15px] font-semibold outline-none"
                value={bpmText}
                onChange={(e) => setBpmText(e.target.value)}
                onBlur={() => commitBpm(Number(bpmText) || s.bpm)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") (e.target as HTMLInputElement).blur()
                  if (e.key === "ArrowUp") {
                    e.preventDefault()
                    commitBpm(s.bpm + (e.shiftKey ? 10 : 1))
                  }
                  if (e.key === "ArrowDown") {
                    e.preventDefault()
                    commitBpm(s.bpm - (e.shiftKey ? 10 : 1))
                  }
                }}
              />
              <button
                type="button"
                aria-label="Subir tempo"
                onClick={() => commitBpm(s.bpm + 1)}
                className="w-8 text-[var(--muted)] hover:text-[var(--text)]"
              >
                +
              </button>
              <button
                type="button"
                onClick={tap}
                className="border-l border-[var(--line-strong)] px-2.5 text-xs font-medium uppercase tracking-wider text-[var(--muted)] hover:text-[var(--text)]"
              >
                Tap
              </button>
            </div>
          </Group>

          <Group label="Figura">
            <Segmented
              value={s.subdivision}
              onChange={(v) => set("subdivision", v)}
              options={SUBDIVISIONS.map((d) => ({ value: d.value, label: d.short, title: d.label }))}
            />
          </Group>

          {/* Pulso + nota actual */}
          <div className="flex h-9 items-center gap-3">
            <div className="flex gap-1.5" aria-hidden>
              {[0, 1, 2, 3].map((b) => (
                <span
                  key={b}
                  className={`h-2 w-2 rounded-full transition-colors duration-75 ${
                    b === beatInBar ? (b === 0 ? "bg-[var(--accent)]" : "bg-[var(--text)]") : "bg-[var(--line-strong)]"
                  }`}
                />
              ))}
            </div>
            <span className="tabular w-10 text-[15px] font-semibold text-[var(--accent)]">
              {currentNote !== null ? midiToNote(currentNote) : ""}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setOptionsOpen((o) => !o)}
            aria-expanded={optionsOpen}
            className="ml-auto flex h-9 items-center gap-1.5 rounded-md border border-[var(--line-strong)] px-3 text-sm text-[var(--muted)] hover:text-[var(--text)] wide:hidden"
          >
            Opciones
            <svg
              width="10"
              height="6"
              viewBox="0 0 10 6"
              className={`transition-transform ${optionsOpen ? "rotate-180" : ""}`}
              aria-hidden
            >
              <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
            </svg>
          </button>
        </div>

        {/* Ajustes de escala / práctica */}
        <div
          className={`${
            optionsOpen ? "block" : "hidden"
          } absolute inset-x-0 bottom-full max-h-[70dvh] overflow-y-auto border-t border-[var(--line-strong)] bg-[var(--panel)] px-3 pb-4 pt-4 shadow-[0_-12px_24px_rgba(0,0,0,0.35)] sm:px-6 wide:static wide:mt-4 wide:block wide:max-h-none wide:overflow-visible wide:border-[var(--line)] wide:!px-0 wide:pb-0 wide:shadow-none`}
        >
          {details}
        </div>
      </section>
    </div>
  )
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
      {label}
    </span>
  )
}
