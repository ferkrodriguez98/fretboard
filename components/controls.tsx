"use client"

import type { ReactNode } from "react"

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">{label}</span>
      {children}
    </label>
  )
}

export function Group({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className}`} role="group" aria-label={label}>
      <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--muted)]">{label}</span>
      {children}
    </div>
  )
}

interface Option {
  value: string
  label: string
  group?: string
}

export function Select({
  value,
  onChange,
  options,
  className = "",
  ariaLabel,
}: {
  value: string
  onChange: (v: string) => void
  options: Option[]
  className?: string
  ariaLabel?: string
}) {
  const groups = options.some((o) => o.group)
    ? options.reduce<Record<string, Option[]>>((acc, o) => {
        ;(acc[o.group ?? ""] ??= []).push(o)
        return acc
      }, {})
    : null

  return (
    <select
      value={value}
      aria-label={ariaLabel}
      onChange={(e) => onChange(e.target.value)}
      className={`native-select h-9 min-w-0 cursor-pointer rounded-md border border-[var(--line-strong)] bg-[var(--raised)] pl-3 text-sm text-[var(--text)] transition-colors hover:border-[var(--faint)] ${className}`}
    >
      {groups
        ? Object.entries(groups).map(([g, opts]) => (
            <optgroup key={g} label={g}>
              {opts.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </optgroup>
          ))
        : options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
    </select>
  )
}

export function Segmented<T extends string | number>({
  value,
  onChange,
  options,
  className = "",
  size = "md",
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode; title?: string }[]
  className?: string
  size?: "sm" | "md"
}) {
  return (
    <div className={`flex h-9 rounded-md border border-[var(--line-strong)] bg-[var(--raised)] p-0.5 ${className}`}>
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={String(o.value)}
            type="button"
            title={o.title}
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={`flex-1 rounded-[5px] ${size === "sm" ? "px-1.5 text-xs" : "px-2.5 text-sm"} tabular whitespace-nowrap transition-colors ${
              active ? "bg-[var(--text)] font-semibold text-[var(--ink)]" : "text-[var(--muted)] hover:text-[var(--text)]"
            }`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function Slider({
  value,
  onChange,
  min = 0,
  max = 1,
  step = 0.05,
  ariaLabel,
  className = "",
}: {
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  step?: number
  ariaLabel?: string
  className?: string
}) {
  return (
    <input
      type="range"
      className={`slider w-full ${className}`}
      min={min}
      max={max}
      step={step}
      value={value}
      aria-label={ariaLabel}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  )
}
