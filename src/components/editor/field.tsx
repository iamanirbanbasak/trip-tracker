'use client'

import { useId, useState, type ReactNode } from 'react'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

/** A labelled text input; `label` doubles as its accessible name. */
export function TextField({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  className,
  inputMode,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  type?: 'text' | 'date' | 'time' | 'email' | 'tel'
  className?: string
  inputMode?: 'text' | 'decimal' | 'numeric' | 'email' | 'tel'
}) {
  const id = useId()
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <Input
        id={id}
        type={type}
        value={value}
        inputMode={inputMode}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="surface h-11 text-base md:text-base [color-scheme:dark]"
      />
    </div>
  )
}

const numberText = (value: number | null): string =>
  value === null || Number.isNaN(value) ? '' : String(value)

const parseNumber = (raw: string): number | null => {
  const cleaned = raw.replace(/,/g, '').trim()
  return cleaned === '' ? null : Number(cleaned)
}

/**
 * A number input that keeps exactly what is typed ("2.", "0.0") while it is
 * being typed, and an empty box as `null` instead of 0.
 */
export function NumberField({
  label,
  value,
  onChange,
  className,
}: {
  label: string
  value: number | null
  onChange: (value: number | null) => void
  className?: string
}) {
  const [text, setText] = useState(() => numberText(value))
  const [shown, setShown] = useState(value)
  // A new value from outside (not from this box's typing) replaces the text.
  if (!Object.is(shown, value)) {
    setShown(value)
    const typed = parseNumber(text)
    if (!Object.is(typed, value)) setText(numberText(value))
  }
  return (
    <TextField
      label={label}
      className={className}
      inputMode="decimal"
      value={text}
      onChange={(raw) => {
        setText(raw)
        const next = parseNumber(raw)
        setShown(next)
        onChange(next)
      }}
    />
  )
}

/** A native select: big, fast and accessible on phones. */
export function SelectField({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: readonly { value: string; label: string }[]
  className?: string
}) {
  const id = useId()
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="surface h-11 w-full rounded-md border px-3 text-base [color-scheme:dark]"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  )
}

/** One section of the editor, with an optional "Add" action. */
export function EditorSection({
  title,
  description,
  onAdd,
  addLabel,
  children,
}: {
  title: string
  description?: string
  onAdd?: () => void
  addLabel?: string
  children: ReactNode
}) {
  return (
    <section className="surface space-y-4 rounded-2xl p-4" aria-label={title}>
      <div>
        <h2 className="font-display text-lg font-bold">{title}</h2>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children}
      {onAdd ? (
        <button
          type="button"
          onClick={onAdd}
          className="min-h-11 w-full rounded-xl border border-dashed border-white/20 text-sm font-medium text-sea"
        >
          {addLabel ?? 'Add'}
        </button>
      ) : null}
    </section>
  )
}

/** A removable row inside a section; `locked` rows say why they can't go. */
export function EditorRow({
  heading,
  onRemove,
  locked,
  children,
}: {
  heading: string
  onRemove?: () => void
  locked?: boolean
  children: ReactNode
}) {
  return (
    <div className="space-y-3 rounded-xl bg-white/5 p-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">{heading}</h3>
        {locked ? (
          <span className="text-xs text-muted-foreground">In use, rename only</span>
        ) : onRemove ? (
          <button
            type="button"
            onClick={onRemove}
            className="min-h-11 px-2 text-sm text-destructive"
            aria-label={`Remove ${heading}`}
          >
            Remove
          </button>
        ) : null}
      </div>
      {children}
    </div>
  )
}

const ZONES: readonly string[] = (() => {
  try {
    return Intl.supportedValuesOf('timeZone')
  } catch (error: unknown) {
    console.warn('This browser cannot list time zones', error)
    return ['UTC']
  }
})()

const ZONE_LIST_ID = 'iana-time-zones'

/** One shared list of every IANA zone; render it once per form. */
export function ZoneSuggestions() {
  return (
    <datalist id={ZONE_LIST_ID}>
      {ZONES.map((z) => (
        <option key={z} value={z} />
      ))}
    </datalist>
  )
}

/** A time zone typed with suggestions from <ZoneSuggestions>, e.g. `Asia/Bangkok`. */
export function ZoneField({
  label,
  value,
  onChange,
  className,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  className?: string
}) {
  const id = useId()
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <Input
        id={id}
        list={ZONE_LIST_ID}
        value={value}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        placeholder="Region/City"
        onChange={(e) => onChange(e.target.value.trim())}
        className="surface h-11 text-base md:text-base"
      />
    </div>
  )
}
