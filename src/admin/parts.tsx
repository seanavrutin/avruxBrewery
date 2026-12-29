import type { ReactNode } from 'react'
import type { ZodError } from 'zod'
import { lookOf, type Look } from '../../shared/schema.ts'
import { palette } from '../palette.ts'

export type Collection<T> = { items: T[] | undefined; error: string }
/** Runs a change, then reports it in a toast that can offer to undo it. */
export type Act = (work: () => Promise<unknown>, done: string, undo?: () => Promise<unknown>) => Promise<boolean>

const ICONS = {
  sale: 'M3 12V4h8l10 10-8 8zM7.5 8.5v.01',
  beers: 'M10 2h4M10 2v6l-3 4v9a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-9l-3-4V2M7 14h10M7 18h10',
  settings: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M8 14.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5',
  back: 'M9 5l7 7-7 7',
  open: 'M15 5l-7 7 7 7',
  plus: 'M12 5v14M5 12h14',
  remove: 'M6 6l12 12M18 6L6 18',
  done: 'M5 12.5l5 5 9-11',
  phone: 'M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2',
  chat: 'M4 20l1.3-4A8.5 8.5 0 1 1 8.5 19zM8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01',
}

export const Icon = ({ name }: { name: keyof typeof ICONS }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[name]} /></svg>
)

/** The coloured top of a screen: the beer as its sale page shows it. */
export function Hero({ look, className = '', children }: { look: Partial<Look>; className?: string; children: ReactNode }) {
  return <header className={`hero themed ${className}`} style={palette(lookOf(look))}>{children}</header>
}

export const Back = ({ to }: { to: string }) => <a className="back" href={`#${to}`} aria-label="חזרה"><Icon name="back" /></a>

/** Appears once there is something to save. */
export function SaveBar({ shown, busy, error }: { shown: boolean; busy: boolean; error: string }) {
  if (!shown) return null
  return (
    <div className="save-bar">
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? 'שומר…' : 'שמירה'}</button>
    </div>
  )
}

/** "יש לתקן: ..." with the Hebrew names of the fields that failed validation. */
export const problems = (error: ZodError, labels: Record<string, string>) =>
  `יש לתקן: ${[...new Set(error.issues.map((i) => labels[String(i.path[0])] ?? String(i.path[0])))].join(', ')}`
