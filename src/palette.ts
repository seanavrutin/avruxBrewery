import type { CSSProperties } from 'react'
import type { Colours, Look } from '../shared/schema.ts'

type Rgb = [number, number, number]

const parse = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb
const mix = (a: Rgb, b: Rgb, share: number) => a.map((v, i) => Math.round(v + (b[i] - v) * share)) as Rgb
const css = (colour: Rgb) => `rgb(${colour.join(' ')})`

const luminance = (colour: Rgb) => {
  const [r, g, b] = colour.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: Rgb, b: Rgb) => {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (light + 0.05) / (dark + 0.05)
}

const WHITE: Rgb = [255, 255, 255]
const DARK: Rgb = [28, 20, 26]
const CREAM: Rgb = [255, 250, 242]

/** Every colour on a beer's page, worked out from its two chosen ones so that any choice stays readable. */
export function palette({ pageColour, labelColour, capColour = '#000000' }: Colours & Partial<Look>): CSSProperties {
  let page = parse(pageColour)
  while (luminance(page) < 0.42) page = mix(page, WHITE, 0.1)
  const label = parse(labelColour)
  const art = mix(page, label, 0.22)
  let ink = mix(label, DARK, 0.68)
  while (contrast(ink, art) < 6 && luminance(ink) > 0.008) ink = mix(ink, DARK, 0.2)
  return {
    '--page': css(page),
    '--sun': css(mix(page, [255, 246, 210], 0.65)),
    '--ink': css(ink),
    '--sky': css(art),
    '--sea': css(label),
    '--cap': capColour,
    '--on-sea': css(contrast(CREAM, label) > contrast(ink, label) ? CREAM : ink),
  } as CSSProperties
}
