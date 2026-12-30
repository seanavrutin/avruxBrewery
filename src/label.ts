import type { PublicSale } from '../shared/schema.ts'

/** What the label's back is made from, and the colours of drawn art. */
export type LabelDetails = Pick<PublicSale, 'beerName' | 'style' | 'abv' | 'description' | 'bottleMl' | 'flavours' | 'pageColour' | 'labelColour' | 'capColour'>

/** The label's outline on the bottle photo, in the photo's own units. A 180 x 65 mm label on a 330 ml bottle, 61 mm across. */
export const LABEL = 'M4 823Q187 829 370 823V1213Q187 1223 4 1213Z'
/** Darkening towards the glass's edges, over the label: position, colour, opacity. */
export const ROUND = [[0, '#000', 0.34], [0.16, '#000', 0.05], [0.3, '#fff', 0.12], [0.5, '#000', 0], [0.84, '#000', 0.06], [1, '#000', 0.36]] as const

/** Karantina glyphs are about 0.4em wide, so long names shrink to fit the label. */
export const nameSize = (name: string) => Math.min(168, 440 / (0.4 * Math.max(1, name.length)))

// The label unrolled: once around the bottle, with the front in the middle and bare glass where the label's ends don't meet.
export const TALL = 512
const AROUND = 1510
const RADIUS = AROUND / (Math.PI * 2)
const PAPER = (TALL * 180) / 65
const GAP = AROUND - PAPER
const FRONT = AROUND / 2
/** The back panel starts this far from the front's middle, just past what is visible at rest. */
const TO_BACK = 336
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
async function unroll(name: string, imageUrl: string, colour: (name: string) => string, sale?: LabelDetails) {
  const words = [name, sale?.description, ...(sale?.flavours ?? []), 'AVRUX מ״ל 0%'].join(' ')
  const [image] = await Promise.all([
    imageUrl ? loadImage(imageUrl).catch(() => null) : null,
    document.fonts.load("700 40px 'Karantina'", words),
    document.fonts.load("500 40px 'Rubik Variable'", words),
  ])
  const ctx = canvas2d(AROUND, TALL)
  const cover = (x: number, width: number) => {
    const scale = Math.max(width / image!.width, TALL / image!.height)
    const [w, h] = [width / scale, TALL / scale]
    ctx.drawImage(image!, (image!.width - w) / 2, (image!.height - h) / 2, w, h, x, 0, width, TALL)
  }

  if (image && image.width / image.height > 1.8) {
    cover(GAP / 2, PAPER)
  } else {
    drawArt(ctx, name, colour, !image, !sale)
    if (image) {
      const half = Math.min(TO_BACK, Math.max(RADIUS, (TALL * image.width) / image.height / 2))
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
  return ctx.canvas
}

function drawArt(ctx: CanvasRenderingContext2D, name: string, colour: (name: string) => string, front: boolean, back: boolean) {
  const middles = [...(front ? [FRONT] : []), ...(back ? [FRONT - 468, FRONT + 468] : [])]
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

function drawBack(ctx: CanvasRenderingContext2D, seam: number, sale: LabelDetails, colour: (name: string) => string) {
  const half = FRONT - TO_BACK
  ctx.fillStyle = colour('--cream')
  ctx.fillRect(seam - half, 0, half * 2, TALL)
  ctx.fillStyle = colour('--ink')
  // Two columns, each about as wide as can be read from one angle. The right one comes first.
  const middle = (half + GAP / 2) / 2
  const [right, left, width] = [seam + middle, seam - middle, 310]

  writeBox(ctx, sale.beerName, right, 24, width, 70, 58)
  writeBox(ctx, sale.description || sale.style || 'Avrux Brewery', right, 104, width, 376, 46)

  const facts = sale.abv === null ? `${sale.bottleMl} מ״ל` : `${sale.abv}%`
  const { flavours } = sale
  if (flavours.length) writeBox(ctx, flavours.join(', '), left, 24, width, 372, 56)
  writeBox(ctx, facts, left, flavours.length ? 412 : 24, width, flavours.length ? 74 : 462, 60)
}

/** Prepares a function that draws the label on the canvas as seen with the bottle turned by an angle. */
export async function wrapLabel(canvas: HTMLCanvasElement, name: string, imageUrl: string, sale?: LabelDetails) {
  const style = getComputedStyle(canvas)
  const [flat, shade] = await Promise.all([
    unroll(name, imageUrl, (key) => style.getPropertyValue(key).trim(), sale),
    loadImage('/bottle-shade.webp'),
  ])
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, -816 * SCALE)
  const outline = new Path2D(LABEL)
  const round = ctx.createLinearGradient(4, 0, 370, 0)
  for (const [at, colour, opacity] of ROUND) round.addColorStop(at, `rgb(${colour === '#fff' ? '255 255 255' : '0 0 0'} / ${opacity})`)

  // Each strip of the canvas shows a slice of the label, wider towards the edges where it curves away
  const angleAt = (x: number) => Math.asin(Math.max(-1, Math.min(1, (x - 187) / 183)))
  const strips = Array.from({ length: 366 }, (_, i) => {
    const angle = angleAt(4 + i)
    const depth = Math.cos(angle)
    return { x: 4 + i, from: angle * RADIUS, wide: (angleAt(5 + i) - angle) * RADIUS, top: 822 + 3 * depth, height: 392 + 2 * depth }
  })

  return (turn: number) => {
    ctx.clearRect(0, 816, 374, 408)
    const bare: number[] = []
    for (const { x, from, wide, top, height } of strips) {
      const at = (((FRONT + from - turn * RADIUS) % AROUND) + AROUND) % AROUND
      if (at < GAP / 2 || at > AROUND - GAP / 2) bare.push(x)
      else ctx.drawImage(flat, at * SCALE, 0, wide * SCALE, TALL * SCALE, x, top, 1, height)
    }
    ctx.globalCompositeOperation = 'multiply'
    ctx.drawImage(shade, 0, 816, 374, 408)
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = round
    ctx.fillRect(0, 816, 374, 408)
    ctx.globalCompositeOperation = 'destination-in'
    ctx.fillStyle = '#000'
    ctx.fill(outline)
    ctx.globalCompositeOperation = 'source-over'
    for (const x of bare) ctx.clearRect(x, 816, 1, 408)
  }
}
