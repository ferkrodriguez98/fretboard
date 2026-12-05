"use client"

import { memo, useEffect, useMemo, useRef, useState } from "react"
import {
  CHROMATIC_NOTES,
  INTERVAL_LABELS,
  noteToMidi,
  pitchClass,
  scaleDegreeOf,
  type InstrumentKind,
} from "@/lib/music"

export type LabelMode = "notes" | "intervals"

interface FretboardProps {
  tuning: string[]
  kind: InstrumentKind
  fretCount: number
  rootPc: number
  intervals: number[]
  labelMode: LabelMode
  showAll: boolean
  playing: number | null
  upcoming: number | null
  rangeLow: number | null
  rangeHigh: number | null
  onNoteClick: (midi: number) => void
}

// Madera del diapasón según el instrumento (sutil)
const BOARD_COLORS: Record<InstrumentKind, string> = {
  bass: "#1d1915",
  guitar: "#271d17",
  ukulele: "#2e2219",
  mandolin: "#221a15",
  banjo: "#241b16",
}

const INLAYS = [3, 5, 7, 9, 15, 17, 19, 21]
const DOUBLE_INLAYS = [12, 24]

// Medidas en px (el SVG usa el tamaño real del contenedor)
const LABEL_GAP = 26 // espacio para los números de traste

function Fretboard({
  tuning,
  kind,
  fretCount,
  rootPc,
  intervals,
  labelMode,
  showAll,
  playing,
  upcoming,
  rangeLow,
  rangeHigh,
  onNoteClick,
}: FretboardProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize({ w: Math.round(width), h: Math.round(height) })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Vertical en pantallas angostas y altas (celular parado)
  const vertical = !!size && size.w < 640 && size.h > size.w * 1.1

  const n = tuning.length
  const openMidis = useMemo(() => tuning.map(noteToMidi), [tuning])

  const W = size?.w ?? 0
  const H = size?.h ?? 0
  const alongTotal = vertical ? H : W
  const acrossTotal = Math.max(0, (vertical ? W : H) - LABEL_GAP)

  // Separación entre cuerdas: llenar el espacio sin exagerar
  const gap = Math.max(18, Math.min(vertical ? 64 : 72, acrossTotal / (n - 1 + 1.3)))
  const EDGE = gap * 0.65
  const across = EDGE * 2 + (n - 1) * gap
  const acrossOffset = (acrossTotal - across) / 2 + (vertical ? LABEL_GAP : 0)

  const OPEN_W = Math.max(34, Math.min(64, gap * 1.1))
  const BOARD_LEN = Math.max(100, alongTotal - OPEN_W - 10)

  // Posición de cada traste: mezcla entre la escala real (2^(1/12)) y una lineal
  // para que los trastes agudos no queden demasiado chicos.
  const fretPos = useMemo(() => {
    const real = (f: number) => (1 - Math.pow(2, -f / 12)) / (1 - Math.pow(2, -fretCount / 12))
    return Array.from({ length: fretCount + 1 }, (_, f) => OPEN_W + BOARD_LEN * (0.55 * real(f) + 0.45 * (f / fretCount)))
  }, [fretCount, OPEN_W, BOARD_LEN])

  const minCell = fretPos[fretCount] - fretPos[fretCount - 1]
  const radius = Math.max(6, Math.min(18, minCell * 0.4, gap * 0.38))
  const fontSize = Math.max(8, radius * 0.8)

  // Coordenadas: a = a lo largo del mástil, c = a lo ancho
  const stringC = (i: number) => {
    // Horizontal: cuerda aguda arriba (como una tablatura).
    // Vertical: cuerda grave a la izquierda (como mirando el instrumento).
    const idx = vertical ? n - 1 - i : i
    return EDGE + idx * gap
  }
  const noteA = (f: number) => (f === 0 ? OPEN_W / 2 - 3 : (fretPos[f - 1] + fretPos[f]) / 2)

  const pt = (a: number, c: number): [number, number] => (vertical ? [c + acrossOffset, a] : [a, c + acrossOffset])

  const boardStart = fretPos[0]
  const boardEnd = fretPos[fretCount]

  const minMidi = Math.min(...openMidis)
  const maxMidi = Math.max(...openMidis)
  const stringWidth = (m: number) => {
    const t = maxMidi === minMidi ? 0.5 : (maxMidi - m) / (maxMidi - minMidi)
    const base = kind === "bass" ? 2.4 : 1.1
    const extra = kind === "bass" ? 2.2 : 2.2
    return base + t * extra
  }
  const isWound = (m: number) => kind === "bass" || m < noteToMidi("G3")

  const rect = (a1: number, a2: number, c1: number, c2: number) => {
    const [x1, y1] = pt(a1, c1)
    const [x2, y2] = pt(a2, c2)
    return { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) }
  }

  const line = (a1: number, c1: number, a2: number, c2: number) => {
    const [x1, y1] = pt(a1, c1)
    const [x2, y2] = pt(a2, c2)
    return { x1, y1, x2, y2 }
  }

  return (
    <div ref={containerRef} className="relative h-full w-full min-h-0 min-w-0">
      {size && size.w > 0 && size.h > 0 && (
      <svg
        viewBox={`0 0 ${W} ${H}`}
                className="absolute inset-0 h-full w-full select-none"
        role="img"
        aria-label="Diapasón"
      >
        {/* Madera */}
        <rect {...rect(boardStart, boardEnd, 0, across)} fill={BOARD_COLORS[kind]} />

        {/* Marcadores */}
        {INLAYS.filter((f) => f <= fretCount).map((f) => {
          const [x, y] = pt(noteA(f), across / 2)
          return <circle key={f} cx={x} cy={y} r={Math.min(6, gap * 0.12)} fill="#3a3129" />
        })}
        {DOUBLE_INLAYS.filter((f) => f <= fretCount).map((f) =>
          [0.27, 0.73].map((k) => {
            const [x, y] = pt(noteA(f), across * k)
            return <circle key={`${f}-${k}`} cx={x} cy={y} r={Math.min(6, gap * 0.12)} fill="#3a3129" />
          }),
        )}

        {/* Trastes */}
        {fretPos.map((a, f) =>
          f === 0 ? (
            <rect key={f} {...rect(a - 5, a + 1, 2, across - 2)} fill="#d9d1bf" rx={1} />
          ) : (
            <line key={f} {...line(a, 3, a, across - 3)} stroke="#8e8a83" strokeWidth={2.5} strokeLinecap="round" />
          ),
        )}

        {/* Números de traste */}
        {Array.from({ length: fretCount + 1 }, (_, f) => f)
          .filter((f) => f === 0 || INLAYS.includes(f) || DOUBLE_INLAYS.includes(f) || f === 1)
          .map((f) => {
            const c = vertical ? -LABEL_GAP / 2 - 2 : across + LABEL_GAP / 2
            const [x, y] = pt(noteA(f), c)
            return (
              <text
                key={f}
                x={x}
                y={y}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={12}
                fill="#6a655c"
                className="tabular"
              >
                {f}
              </text>
            )
          })}

        {/* Cuerdas */}
        {openMidis.map((m, i) => {
          const c = stringC(i)
          return (
            <line
              key={i}
              {...line(4, c, boardEnd + 8, c)}
              stroke={isWound(m) ? "#a99c86" : "#cfc9be"}
              strokeWidth={stringWidth(m)}
              opacity={0.9}
            />
          )
        })}

        {/* Notas */}
        {openMidis.map((open, i) =>
          Array.from({ length: fretCount + 1 }, (_, f) => {
            const midi = open + f
            const degree = scaleDegreeOf(midi, rootPc, intervals)
            const inScale = degree >= 0
            const isRoot = pitchClass(midi) === rootPc && inScale
            const isPlaying = playing === midi
            const isNext = !isPlaying && upcoming === midi
            const inRange = rangeLow !== null && rangeHigh !== null && midi >= rangeLow && midi <= rangeHigh
            const [x, y] = pt(noteA(f), stringC(i))
            const label = labelMode === "intervals" ? INTERVAL_LABELS[(pitchClass(midi) - rootPc + 12) % 12] : CHROMATIC_NOTES[pitchClass(midi)]

            if (!inScale && !isPlaying) {
              // Nota fuera de la escala: invisible (o tenue) pero clickeable
              return (
                <g key={`${i}-${f}`} onClick={() => onNoteClick(midi)} className="cursor-pointer">
                  <circle cx={x} cy={y} r={radius} fill="transparent" />
                  {(showAll || f === 0) && (
                    <text
                      x={x}
                      y={y}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={fontSize * 0.9}
                      fill={f === 0 ? "#8f897e" : "#5d5850"}
                      fontWeight={f === 0 ? 600 : 400}
                    >
                      {label}
                    </text>
                  )}
                </g>
              )
            }

            let fill = inRange ? "#e9e3d6" : "#9b958a"
            let text = "#1a1714"
            if (isRoot) {
              fill = inRange ? "#e2553b" : "#9a4433"
              text = "#fff6ef"
            }
            if (isPlaying) {
              fill = "#f0a42e"
              text = "#1a1200"
            }

            return (
              <g key={`${i}-${f}`} onClick={() => onNoteClick(midi)} className="cursor-pointer">
                {isNext && (
                  <circle cx={x} cy={y} r={radius + 4} fill="none" stroke="#f0a42e" strokeWidth={2} opacity={0.7} />
                )}
                {isPlaying && <circle cx={x} cy={y} r={radius + 6} fill="#f0a42e" opacity={0.22} />}
                <circle cx={x} cy={y} r={isPlaying ? radius + 1.5 : radius} fill={fill} />
                <text
                  x={x}
                  y={y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={label.length > 2 ? fontSize * 0.8 : fontSize}
                  fontWeight={600}
                  fill={text}
                >
                  {label}
                </text>
              </g>
            )
          }),
        )}
      </svg>
      )}
    </div>
  )
}

export default memo(Fretboard)
