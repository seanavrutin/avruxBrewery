import { useEffect, useMemo, useRef, type PointerEvent } from 'react'
import type { Look } from '../../shared/schema.ts'

const COLUMNS = 48
const ROWS = 12

/** Lightness and saturation run between two ends that always look good, so any point is a usable colour. */
type Range = { light: [number, number]; saturation: [number, number]; swatches: string[] }
const PAGE: Range = { light: [91, 72], saturation: [58, 36], swatches: ['#f2cbb3', '#f3deaa', '#cfdcc3', '#bfd6e6', '#d8c6e0', '#e5d8c3', '#dcdad6'] }
const LABEL: Range = { light: [66, 30], saturation: [48, 36], swatches: ['#bd737b', '#d09a3c', '#86a37b', '#4f7fa3', '#8a5f93', '#7a5442', '#3d3b40'] }
const CAP: Range = { light: [70, 24], saturation: [78, 62], swatches: ['#000000', '#a3a6ab', '#f4f1ea', '#c9a13b', '#b3322c', '#2f7a48', '#2c5f9e'] }

function hex(hue: number, saturation: number, light: number) {
  const s = saturation / 100, l = light / 100
  const channel = (n: number) => {
    const k = (n + hue / 30) % 12
    return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0')
  }
  return `#${channel(0)}${channel(8)}${channel(4)}`
}
const between = ([from, to]: [number, number], share: number) => from + (to - from) * share
const grid = (range: Range) =>
  Array.from({ length: COLUMNS * ROWS }, (_, i) => {
    const down = Math.floor(i / COLUMNS) / (ROWS - 1)
    return hex(((i % COLUMNS) / COLUMNS) * 360, between(range.saturation, down), between(range.light, down))
  })

export function ColourPicker({ value, onChange }: { value: Look; onChange: (colours: Partial<Look>) => void }) {
  return (
    <div className="group colours">
      <Palette legend="רקע" range={PAGE} value={value.pageColour} onChange={(pageColour) => onChange({ pageColour })} />
      <Palette legend="תווית וטקסט" range={LABEL} value={value.labelColour} onChange={(labelColour) => onChange({ labelColour })} />
      <Palette legend="פקק" range={CAP} value={value.capColour} onChange={(capColour) => onChange({ capColour })} />
    </div>
  )
}

/** Drag anywhere over the colours, or tap a ready one. */
function Palette({ legend, range, value, onChange }: { legend: string; range: Range; value: string; onChange: (colour: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const colours = useMemo(() => grid(range), [range])
  const at = colours.indexOf(value)

  useEffect(() => {
    const context = canvas.current!.getContext('2d')!
    colours.forEach((colour, i) => {
      context.fillStyle = colour
      context.fillRect(i % COLUMNS, Math.floor(i / COLUMNS), 1, 1)
    })
  }, [colours])

  function pick(event: PointerEvent<HTMLElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const cell = (position: number, size: number, count: number) => Math.max(0, Math.min(count - 1, Math.floor((position / size) * count)))
    const colour = colours[cell(event.clientY - box.top, box.height, ROWS) * COLUMNS + cell(event.clientX - box.left, box.width, COLUMNS)]
    if (colour !== value) onChange(colour)
  }

  return (
    <fieldset>
      <legend>{legend}</legend>
      <div
        className="spectrum"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pick(e) }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && pick(e)}
      >
        <canvas ref={canvas} width={COLUMNS} height={ROWS} />
        {at >= 0 && (
          <span style={{ background: value, left: `${(((at % COLUMNS) + 0.5) / COLUMNS) * 100}%`, top: `${((Math.floor(at / COLUMNS) + 0.5) / ROWS) * 100}%` }} />
        )}
      </div>
      <div className="swatches">
        {range.swatches.map((colour, i) => (
          <button key={colour} type="button" aria-label={`${legend} ${i + 1}`} aria-pressed={colour === value} style={{ background: colour }} onClick={() => onChange(colour)} />
        ))}
      </div>
    </fieldset>
  )
}
