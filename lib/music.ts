// Teoría musical: notas, afinaciones, escalas y generación de secuencias.
// Todo se maneja internamente con números MIDI para evitar errores de octava.

export const CHROMATIC_NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const

export const INTERVAL_LABELS = ["1", "b2", "2", "b3", "3", "4", "b5", "5", "b6", "6", "b7", "7"]

/** "C#3" -> 49 */
export function noteToMidi(note: string): number {
  const m = /^([A-G]#?)(-?\d)$/.exec(note)
  if (!m) return NaN
  const pc = CHROMATIC_NOTES.indexOf(m[1] as (typeof CHROMATIC_NOTES)[number])
  return (Number(m[2]) + 1) * 12 + pc
}

/** 49 -> "C#3" */
export function midiToNote(midi: number): string {
  return `${CHROMATIC_NOTES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`
}

export const pitchClass = (midi: number) => ((midi % 12) + 12) % 12

export const midiToFrequency = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)

// ---------------------------------------------------------------------------
// Instrumentos

/** Familia de sonido / aspecto del instrumento */
export type InstrumentKind = "bass" | "guitar" | "ukulele" | "mandolin" | "banjo"

export interface Tuning {
  name: string
  /** De la cuerda más aguda (arriba) a la más grave (abajo) */
  notes: string[]
}

export interface Instrument {
  name: string
  kind: InstrumentKind
  tunings: Record<string, Tuning>
}

export const INSTRUMENTS: Record<string, Instrument> = {
  "bass-4": {
    name: "Bajo 4",
    kind: "bass",
    tunings: {
      standard: { name: "Standard · EADG", notes: ["G2", "D2", "A1", "E1"] },
      "drop-d": { name: "Drop D · DADG", notes: ["G2", "D2", "A1", "D1"] },
      "d-standard": { name: "D Standard · DGCF", notes: ["F2", "C2", "G1", "D1"] },
      "drop-c": { name: "Drop C · CGCF", notes: ["F2", "C2", "G1", "C1"] },
    },
  },
  "bass-5": {
    name: "Bajo 5",
    kind: "bass",
    tunings: {
      standard: { name: "Standard · BEADG", notes: ["G2", "D2", "A1", "E1", "B0"] },
      "drop-a": { name: "Drop A · AEADG", notes: ["G2", "D2", "A1", "E1", "A0"] },
      "drop-g": { name: "Drop G · GDADG", notes: ["G2", "D2", "A1", "D1", "G0"] },
    },
  },
  "bass-6": {
    name: "Bajo 6",
    kind: "bass",
    tunings: {
      standard: { name: "Standard · BEADGC", notes: ["C3", "G2", "D2", "A1", "E1", "B0"] },
      "drop-a": { name: "Drop A · AEADGC", notes: ["C3", "G2", "D2", "A1", "E1", "A0"] },
    },
  },
  "guitar-6": {
    name: "Guitarra 6",
    kind: "guitar",
    tunings: {
      standard: { name: "Standard · EADGBE", notes: ["E4", "B3", "G3", "D3", "A2", "E2"] },
      "drop-d": { name: "Drop D · DADGBE", notes: ["E4", "B3", "G3", "D3", "A2", "D2"] },
      "d-standard": { name: "D Standard · DGCFAD", notes: ["D4", "A3", "F3", "C3", "G2", "D2"] },
      "drop-c": { name: "Drop C · CGCFAD", notes: ["D4", "A3", "F3", "C3", "G2", "C2"] },
      dadgad: { name: "DADGAD", notes: ["D4", "A3", "G3", "D3", "A2", "D2"] },
      "open-g": { name: "Open G · DGDGBD", notes: ["D4", "B3", "G3", "D3", "G2", "D2"] },
      "open-d": { name: "Open D · DADF#AD", notes: ["D4", "A3", "F#3", "D3", "A2", "D2"] },
    },
  },
  "guitar-7": {
    name: "Guitarra 7",
    kind: "guitar",
    tunings: {
      standard: { name: "Standard · BEADGBE", notes: ["E4", "B3", "G3", "D3", "A2", "E2", "B1"] },
      "drop-a": { name: "Drop A · AEADGBE", notes: ["E4", "B3", "G3", "D3", "A2", "E2", "A1"] },
      "drop-g": { name: "Drop G · GDADGBE", notes: ["E4", "B3", "G3", "D3", "A2", "D2", "G1"] },
    },
  },
  "guitar-8": {
    name: "Guitarra 8",
    kind: "guitar",
    tunings: {
      standard: { name: "Standard · F#BEADGBE", notes: ["E4", "B3", "G3", "D3", "A2", "E2", "B1", "F#1"] },
      "drop-e": { name: "Drop E · EBEADGBE", notes: ["E4", "B3", "G3", "D3", "A2", "E2", "B1", "E1"] },
      "drop-d": { name: "Drop D · F#BEADGBD", notes: ["D4", "B3", "G3", "D3", "A2", "E2", "B1", "F#1"] },
      eadgcfad: { name: "EADGCFAD", notes: ["D4", "A3", "F3", "C3", "G2", "D2", "A1", "E1"] },
      dadadgbe: { name: "DADADGBE", notes: ["E4", "B3", "G3", "D3", "A2", "D2", "A1", "D1"] },
    },
  },
  ukulele: {
    name: "Ukelele",
    kind: "ukulele",
    tunings: {
      standard: { name: "Standard · gCEA", notes: ["A4", "E4", "C4", "G4"] },
      "low-g": { name: "Low G · GCEA", notes: ["A4", "E4", "C4", "G3"] },
      baritone: { name: "Barítono · DGBE", notes: ["E4", "B3", "G3", "D3"] },
    },
  },
  mandolin: {
    name: "Mandolina",
    kind: "mandolin",
    tunings: {
      standard: { name: "Standard · GDAE", notes: ["E5", "A4", "D4", "G3"] },
    },
  },
  "banjo-5": {
    name: "Banjo 5",
    kind: "banjo",
    tunings: {
      standard: { name: "Open G · gDGBD", notes: ["D4", "B3", "G3", "D3", "G4"] },
      "double-c": { name: "Double C · gCGCD", notes: ["D4", "C4", "G3", "C3", "G4"] },
    },
  },
}

export function getTuning(instrumentKey: string, tuningKey: string): { instrument: Instrument; tuning: Tuning } {
  const instrument = INSTRUMENTS[instrumentKey] ?? INSTRUMENTS["bass-4"]
  const tuning = instrument.tunings[tuningKey] ?? Object.values(instrument.tunings)[0]
  return { instrument, tuning }
}

// ---------------------------------------------------------------------------
// Escalas

export interface Scale {
  name: string
  intervals: number[]
  group: string
}

export const SCALES: Record<string, Scale> = {
  ionian: { name: "Mayor (Jónico)", intervals: [0, 2, 4, 5, 7, 9, 11], group: "Modos" },
  dorian: { name: "Dórico", intervals: [0, 2, 3, 5, 7, 9, 10], group: "Modos" },
  phrygian: { name: "Frigio", intervals: [0, 1, 3, 5, 7, 8, 10], group: "Modos" },
  lydian: { name: "Lidio", intervals: [0, 2, 4, 6, 7, 9, 11], group: "Modos" },
  mixolydian: { name: "Mixolidio", intervals: [0, 2, 4, 5, 7, 9, 10], group: "Modos" },
  aeolian: { name: "Menor natural (Eólico)", intervals: [0, 2, 3, 5, 7, 8, 10], group: "Modos" },
  locrian: { name: "Locrio", intervals: [0, 1, 3, 5, 6, 8, 10], group: "Modos" },

  "harmonic-minor": { name: "Menor armónica", intervals: [0, 2, 3, 5, 7, 8, 11], group: "Menores" },
  "melodic-minor": { name: "Menor melódica", intervals: [0, 2, 3, 5, 7, 9, 11], group: "Menores" },

  "pentatonic-major": { name: "Pentatónica mayor", intervals: [0, 2, 4, 7, 9], group: "Pentatónicas y blues" },
  "pentatonic-minor": { name: "Pentatónica menor", intervals: [0, 3, 5, 7, 10], group: "Pentatónicas y blues" },
  "blues-major": { name: "Blues mayor", intervals: [0, 2, 3, 4, 7, 9], group: "Pentatónicas y blues" },
  "blues-minor": { name: "Blues menor", intervals: [0, 3, 5, 6, 7, 10], group: "Pentatónicas y blues" },

  "bebop-dominant": { name: "Bebop dominante", intervals: [0, 2, 4, 5, 7, 9, 10, 11], group: "Jazz" },
  "bebop-major": { name: "Bebop mayor", intervals: [0, 2, 4, 5, 7, 8, 9, 11], group: "Jazz" },
  "super-locrian": { name: "Alterada (Súper locria)", intervals: [0, 1, 3, 4, 6, 8, 10], group: "Jazz" },
  "whole-tone": { name: "Tonos enteros", intervals: [0, 2, 4, 6, 8, 10], group: "Jazz" },
  diminished: { name: "Disminuida (T-S)", intervals: [0, 2, 3, 5, 6, 8, 9, 11], group: "Jazz" },

  "hungarian-minor": { name: "Húngara menor", intervals: [0, 2, 3, 6, 7, 8, 11], group: "Otras" },
  arabic: { name: "Árabe", intervals: [0, 1, 4, 5, 7, 8, 11], group: "Otras" },
  gypsy: { name: "Gitana", intervals: [0, 1, 4, 5, 7, 8, 10], group: "Otras" },
  "ukrainian-dorian": { name: "Dórico ucraniano", intervals: [0, 2, 3, 6, 7, 9, 10], group: "Otras" },
  prometheus: { name: "Prometeo", intervals: [0, 2, 4, 6, 9, 10], group: "Otras" },
  tritone: { name: "Tritono", intervals: [0, 1, 4, 6, 7, 10], group: "Otras" },
  japanese: { name: "Japonesa", intervals: [0, 1, 5, 7, 8], group: "Otras" },
  hirajoshi: { name: "Hirajoshi", intervals: [0, 2, 3, 7, 8], group: "Otras" },
  "in-sen": { name: "In Sen", intervals: [0, 1, 5, 7, 10], group: "Otras" },
  iwato: { name: "Iwato", intervals: [0, 1, 5, 6, 10], group: "Otras" },
  kumoi: { name: "Kumoi", intervals: [0, 2, 3, 7, 9], group: "Otras" },
  pelog: { name: "Pelog", intervals: [0, 1, 3, 7, 8], group: "Otras" },
}

export function getScale(key: string): Scale {
  return SCALES[key] ?? SCALES.ionian
}

/** Distancia en semitonos (0-11) desde la tónica, o -1 si la nota no está en la escala */
export function scaleDegreeOf(midi: number, rootPc: number, intervals: number[]): number {
  const d = (pitchClass(midi) - rootPc + 12) % 12
  return intervals.includes(d) ? d : -1
}

// ---------------------------------------------------------------------------
// Patrones de práctica

export const PATTERNS: Record<string, { name: string }> = {
  ascending: { name: "Subiendo" },
  descending: { name: "Bajando" },
  upDown: { name: "Sube y baja" },
  downUp: { name: "Baja y sube" },
  "thirds-ascending": { name: "Terceras subiendo" },
  "thirds-descending": { name: "Terceras bajando" },
}

export const SUBDIVISIONS = [
  { value: 1, label: "Negras", short: "1/4" },
  { value: 2, label: "Corcheas", short: "1/8" },
  { value: 3, label: "Tresillos", short: "3" },
  { value: 4, label: "Semicorcheas", short: "1/16" },
]

/** Todas las notas de la escala que existen en el diapasón, ordenadas de grave a aguda (MIDI, sin repetir). */
export function getAvailableNotes(tuning: string[], rootPc: number, intervals: number[], fretCount: number): number[] {
  const set = new Set<number>()
  for (const open of tuning) {
    const base = noteToMidi(open)
    for (let f = 0; f <= fretCount; f++) {
      const m = base + f
      if (scaleDegreeOf(m, rootPc, intervals) >= 0) set.add(m)
    }
  }
  return [...set].sort((a, b) => a - b)
}

/** Rango por defecto: de la tónica más grave a la misma tónica una octava arriba. */
export function defaultRange(available: number[], rootPc: number): [number, number] | null {
  if (available.length < 2) return null
  const lowRoot = available.find((m) => pitchClass(m) === rootPc)
  if (lowRoot !== undefined) {
    const octave = lowRoot + 12
    if (available.includes(octave)) return [lowRoot, octave]
    const higher = available.filter((m) => m > lowRoot)
    if (higher.length) return [lowRoot, higher[higher.length - 1]]
  }
  const low = available[0]
  const high = available.find((m) => m >= low + 12) ?? available[available.length - 1]
  return [low, high]
}

/**
 * Genera la secuencia de práctica (en MIDI) para el rango [low, high].
 * `available` es la lista ordenada de notas de la escala en el instrumento.
 */
export function generateSequence(available: number[], low: number, high: number, pattern: string): number[] {
  const lo = Math.min(low, high)
  const hi = Math.max(low, high)
  const range = available.filter((m) => m >= lo && m <= hi)
  if (range.length < 2) return range

  switch (pattern) {
    case "descending":
      return [...range].reverse()
    case "upDown":
      return [...range, ...range.slice(1, -1).reverse()]
    case "downUp": {
      const down = [...range].reverse()
      return [...down, ...range.slice(1, -1)]
    }
    case "thirds-ascending":
    case "thirds-descending": {
      // Cada nota seguida de su tercera diatónica (dos grados arriba en la escala)
      const walk = pattern === "thirds-ascending" ? range : [...range].reverse()
      const seq: number[] = []
      for (const m of walk) {
        const i = available.indexOf(m)
        const third = available[i + 2]
        if (third !== undefined) seq.push(m, third)
      }
      return seq
    }
    case "ascending":
    default:
      return range
  }
}
