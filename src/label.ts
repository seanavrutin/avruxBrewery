import type { PublicSale } from '../shared/schema.ts'

/** The label's outline on the bottle photo, in the photo's own units. */
export const LABEL = 'M4 767Q187 773 370 767V1269Q187 1279 4 1269Z'
/** Darkening towards the glass's edges, over the label: position, colour, opacity. */
export const ROUND = [[0, '#000', 0.34], [0.16, '#000', 0.05], [0.3, '#fff', 0.12], [0.5, '#000', 0], [0.84, '#000', 0.06], [1, '#000', 0.36]] as const

/** Karantina glyphs are about 0.4em wide, so long names shrink to fit the label. */
export const nameSize = (name: string) => Math.min(168, 340 / (0.4 * Math.max(1, name.length)))

// The label unrolled: once around the bottle, with the front in the middle.
const RADIUS = 183
const AROUND = 1150
const TALL = 512
const FRONT = AROUND / 2
/** The back panel starts this far from the front's middle, just past what is visible at rest. */
const TO_BACK = 256
/** The first bit is repeated after the end, so a strip can cross the seam. */
const SPARE = 60
const SCALE = 2

export const loadImage = async (url: string) => {
  const image = new Image()
  image.src = url
  await image.decode()
  return image
}

const canvas2d = (width: number, height: number) => {
  const canvas = document.createElement('canvas')
  canvas.width = width * SCALE
  canvas.height = height * SCALE
  const ctx = canvas.getContext('2d')!
  ctx.scale(SCALE, SCALE)
  return ctx
}

const setDirection = (ctx: CanvasRenderingContext2D, text: string) => {
  ctx.direction = /[א-ת]/.test(text) ? 'rtl' : 'ltr'
}

/** Writes centred lines in the largest size that fits the box. */
function writeBox(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, height: number, largest: number) {
  setDirection(ctx, text)
  ctx.textAlign = 'center'
  let lines: string[] = []
  let size = largest
  for (; ; size -= 2) {
    ctx.font = `500 ${size}px 'Rubik Variable'`
    lines = []
    for (const word of text.split(/\s+/)) {
      const longer = lines.length ? `${lines.at(-1)} ${word}` : word
      if (lines.length && ctx.measureText(longer).width <= width) lines[lines.length - 1] = longer
      else lines.push(word)
    }
    if (size <= 26 || (lines.length * size * 1.22 <= height && lines.every((line) => ctx.measureText(line).width <= width))) break
  }
  const most = Math.floor(height / (size * 1.22))
  if (lines.length > most) lines = [...lines.slice(0, most - 1), `${lines[most - 1]}…`]
  const top = y + (height - lines.length * size * 1.22) / 2
  lines.forEach((line, i) => ctx.fillText(line, x, top + size * (0.95 + i * 1.22), width))
}

/** The whole label laid flat: Sean's wide design as is, or a front with a back made from the beer's details. */
async function unroll(name: string, imageUrl: string, colour: (name: string) => string, sale?: PublicSale) {
  const words = [name, sale?.description, ...(sale?.flavours ?? []), 'AVRUX מרירות 0%'].join(' ')
  const [image] = await Promise.all([
    imageUrl ? loadImage(imageUrl).catch(() => null) : null,
    document.fonts.load("700 40px 'Karantina'", words),
    document.fonts.load("500 40px 'Rubik Variable'", words),
  ])
  const ctx = canvas2d(AROUND + SPARE, TALL)
  const cover = (x: number, width: number) => {
    const scale = Math.max(width / image!.width, TALL / image!.height)
    const [w, h] = [width / scale, TALL / scale]
    ctx.drawImage(image!, (image!.width - w) / 2, (image!.height - h) / 2, w, h, x, 0, width, TALL)
  }

  if (image && image.width / image.height > 1.8) {
    cover(0, AROUND)
  } else {
    drawArt(ctx, name, colour, !image, !sale)
    if (image) {
      const half = Math.min(TO_BACK, Math.max(183, (TALL * image.width) / image.height / 2))
      cover(FRONT - half, half * 2)
      // A narrower picture continues to the back panel in the colours of its own edges
      for (const [from, to] of [[FRONT - half, FRONT - TO_BACK], [FRONT + half - 1, FRONT + half]]) {
        if (half < TO_BACK) ctx.drawImage(ctx.canvas, from * SCALE, 0, 1, TALL * SCALE, to, 0, TO_BACK - half, TALL)
      }
    }
    if (sale) {
      // The panel sits across the seam, so each half of it is drawn at its own end
      for (const seam of [0, AROUND]) drawBack(ctx, seam, sale, colour)
    }
  }
  ctx.drawImage(ctx.canvas, 0, 0, SPARE * SCALE, TALL * SCALE, AROUND, 0, SPARE, TALL)
  return ctx.canvas
}

function drawArt(ctx: CanvasRenderingContext2D, name: string, colour: (name: string) => string, front: boolean, back: boolean) {
  const middles = [...(front ? [FRONT] : []), ...(back ? [0, AROUND] : [])]
  const disc = (x: number, radius: number, fill: string) => {
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.arc(x, 324, radius, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = colour('--sky')
  ctx.fillRect(0, 0, AROUND, TALL)
  for (const x of middles) {
    disc(x, 140, colour('--sun'))
    disc(x, 96, colour('--cream'))
  }
  ctx.fillStyle = colour('--sea')
  ctx.fillRect(0, 324, AROUND, TALL)
  ctx.strokeStyle = colour('--sky')
  ctx.lineWidth = 9
  const step = AROUND / 6
  for (const y of [362, 400, 438]) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    for (let i = 0; i < 6; i++) ctx.quadraticCurveTo((i + 0.5) * step, y + (i % 2 ? 32 : -32), (i + 1) * step, y)
    ctx.stroke()
  }
  ctx.textAlign = 'center'
  for (const x of middles) {
    setDirection(ctx, name)
    ctx.fillStyle = colour('--ink')
    ctx.font = `700 ${nameSize(name)}px 'Karantina'`
    ctx.fillText(name, x, 149)
    ctx.direction = 'ltr'
    ctx.fillStyle = colour('--on-sea')
    ctx.font = "700 21px 'Rubik Variable'"
    ctx.letterSpacing = '4px'
    ctx.fillText('AVRUX BREWERY', x, 486)
    ctx.letterSpacing = '0px'
  }
}

function drawBack(ctx: CanvasRenderingContext2D, seam: number, sale: PublicSale, colour: (name: string) => string) {
  const half = FRONT - TO_BACK
  ctx.fillStyle = colour('--cream')
  ctx.fillRect(seam - half, 0, half * 2, TALL)
  const ink = colour('--ink')
  ctx.fillStyle = ink
  // Two columns, each about as wide as can be read from one angle. The right one comes first.
  const [right, left, width] = [seam + 158, seam - 158, 272]
  ctx.fillRect(seam - 1, 50, 2, TALL - 100)

  writeBox(ctx, sale.beerName, right, 24, width, 70, 58)
  writeBox(ctx, sale.description || sale.style || 'Avrux Brewery', right, 104, width, 376, 46)

  const tastes = ([['מרירות', sale.bitterness], ['גוף', sale.body], ['מתיקות', sale.sweetness]] as const).filter(([, value]) => value !== null)
  let y = 30
  for (const [label, value] of tastes) {
    ctx.direction = 'rtl'
    ctx.textAlign = 'right'
    ctx.font = "500 38px 'Rubik Variable'"
    ctx.fillText(label, left + width / 2, y + 32)
    ctx.globalAlpha = 0.16
    ctx.fillRect(left - width / 2, y + 48, width, 16)
    ctx.globalAlpha = 1
    ctx.fillStyle = colour('--sea')
    const full = (width * value!) / 10
    ctx.fillRect(left + width / 2 - full, y + 48, full, 16)
    ctx.fillStyle = ink
    y += 88
  }
  const facts = sale.abv === null ? `${sale.bottleMl} מ״ל` : `${sale.abv}%`
  writeBox(ctx, facts, left, 412, width, 74, 60)
  if (sale.flavours.length) writeBox(ctx, sale.flavours.join(', '), left, y, width, 404 - y, 40)
}

/** Prepares a function that draws the label on the canvas as seen with the bottle turned by an angle. */
export async function wrapLabel(canvas: HTMLCanvasElement, name: string, imageUrl: string, sale?: PublicSale) {
  const style = getComputedStyle(canvas)
  const [flat, shade] = await Promise.all([
    unroll(name, imageUrl, (key) => style.getPropertyValue(key).trim(), sale),
    loadImage('/bottle-shade.webp'),
  ])
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, -760 * SCALE)
  const outline = new Path2D(LABEL)
  const round = ctx.createLinearGradient(4, 0, 370, 0)
  for (const [at, colour, opacity] of ROUND) round.addColorStop(at, `rgb(${colour === '#fff' ? '255 255 255' : '0 0 0'} / ${opacity})`)

  // Each strip of the canvas shows a slice of the label, wider towards the edges where it curves away
  const angleAt = (x: number) => Math.asin(Math.max(-1, Math.min(1, (x - 187) / RADIUS)))
  const strips = Array.from({ length: 366 }, (_, i) => {
    const angle = angleAt(4 + i)
    const depth = Math.cos(angle)
    return { x: 4 + i, from: angle * RADIUS, wide: (angleAt(5 + i) - angle) * RADIUS, top: 766 + 3 * depth, height: 504 + 2 * depth }
  })

  return (turn: number) => {
    ctx.clearRect(0, 760, 374, 525)
    for (const { x, from, wide, top, height } of strips) {
      const at = (((FRONT + from - turn * RADIUS) % AROUND) + AROUND) % AROUND
      ctx.drawImage(flat, at * SCALE, 0, wide * SCALE, TALL * SCALE, x, top, 1, height)
    }
    ctx.globalCompositeOperation = 'multiply'
    ctx.drawImage(shade, 0, 760, 374, 525)
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = round
    ctx.fillRect(0, 760, 374, 525)
    ctx.globalCompositeOperation = 'destination-in'
    ctx.fillStyle = '#000'
    ctx.fill(outline)
    ctx.globalCompositeOperation = 'source-over'
  }
}
