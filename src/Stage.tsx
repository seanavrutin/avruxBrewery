import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { Bottle } from './Bottle.tsx'
import { turnGlass } from './glass.ts'
import { wrapLabel, type LabelDetails } from './label.ts'
import { spin } from './spin.ts'

type Props = { name: string; imageUrl: string; sale?: LabelDetails }

/** The large bottle: a drag turns it, a tap opens it over the whole screen. */
export function Stage(props: Props) {
  const [open, setOpen] = useState(false)
  const pressedAt = useRef(0)

  function tap(event: MouseEvent) {
    // A drag ends with a click too. A click from the keyboard has no detail
    if (event.detail && Math.abs(event.clientX - pressedAt.current) > 8) return
    setOpen(true)
  }
  return (
    <>
      <div className="stage" onPointerDownCapture={(e) => { pressedAt.current = e.clientX }} onClick={tap}>
        <Turntable {...props} />
        <button className="expand" type="button" aria-label="הבקבוק במסך מלא">
          <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" /></svg>
        </button>
      </div>
      {open && <Viewer {...props} onClose={() => setOpen(false)} />}
    </>
  )
}

const VIEWS = { bottle: 'הבקבוק', near: 'מקרוב', flat: 'התווית' }
type View = keyof typeof VIEWS

function Viewer({ onClose, ...props }: Props & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [view, setView] = useState<View>('bottle')
  const [ratio, setRatio] = useState(1)
  useEffect(() => {
    dialog.current!.showModal()
    // Otherwise the close button opens with a focus ring
    dialog.current!.focus()
  }, [])
  const views = (Object.keys(VIEWS) as View[]).filter((key) => key !== 'flat' || props.imageUrl)

  return (
    <dialog ref={dialog} tabIndex={-1} className={`viewer ${view}`} aria-label={props.name || 'הבקבוק'} onClose={onClose}>
      <Turntable {...props} large />
      {view === 'flat' && (
        <img
          className={ratio > 1.8 ? 'wide' : undefined} style={{ aspectRatio: ratio }} src={props.imageUrl} alt={`התווית של ${props.name}`}
          onLoad={(e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)}
        />
      )}
      <button className="close" type="button" aria-label="סגירה" onClick={() => dialog.current!.close()}>×</button>
      <div className="parts">
        {views.map((key) => <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}>{VIEWS[key]}</button>)}
      </div>
    </dialog>
  )
}

/** The glass with its drops and cap, and the label over it, are redrawn as the bottle turns. */
function Turntable({ name, imageUrl, sale, large = false }: Props & { large?: boolean }) {
  const area = useRef<HTMLDivElement>(null)
  const glass = useRef<HTMLCanvasElement>(null)
  const label = useRef<HTMLCanvasElement>(null)
  const drawLabel = useRef<(turn: number) => void>(undefined)
  const drawGlass = useRef<(turn: number, cap: string) => void>(undefined)
  const angle = useRef(0)
  const cap = sale?.capColour ?? '#000000'
  const paint = useRef(cap)
  const [wrapped, setWrapped] = useState(false)
  // Everything printed on the label. The admin builds a new `sale` on each render
  const print = JSON.stringify([name, imageUrl, sale && [sale.beerName, sale.style, sale.abv, sale.description, sale.bottleMl, sale.flavours, sale.pageColour, sale.labelColour]])

  useEffect(() => {
    let gone = false
    // While the admin types, the label waits for a pause
    const timer = setTimeout(() => {
      wrapLabel(label.current!, name, imageUrl, sale).then(
        (draw) => {
          if (gone) return
          drawLabel.current = draw
          draw(angle.current)
          setWrapped(true)
        },
        () => {}, // The still bottle underneath remains
      )
    }, drawLabel.current ? 300 : 0)
    return () => {
      gone = true
      clearTimeout(timer)
    }
  }, [print])

  useEffect(() => {
    if (!wrapped) return
    const canvas = glass.current!
    let cleanup: (() => void) | undefined
    let gone = false
    turnGlass(canvas, large).then(
      (draw) => {
        if (gone) return
        drawGlass.current = draw
        // The bare glass between the label's ends would show the still label underneath
        area.current!.classList.add('turning')
        cleanup = spin(area.current!, () => canvas.clientWidth / 2, (turn) => {
          angle.current = turn
          draw(turn, paint.current)
          drawLabel.current!(turn)
          // Sways a little as it goes round, and stands as before when it is back at the front
          canvas.parentElement!.style.setProperty('--sway', `${Math.sin(turn) * 3.5}deg`)
        })
      },
      () => {},
    )
    return () => {
      gone = true
      cleanup?.()
      // Browsers keep only a few WebGL contexts and drop the oldest, which may be a bottle still on screen
      if (!canvas.isConnected) canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }, [wrapped, large])

  useEffect(() => {
    paint.current = cap
    drawGlass.current?.(angle.current, cap)
  }, [cap])

  function tilt(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse') return
    const box = event.currentTarget.getBoundingClientRect()
    event.currentTarget.style.setProperty('--turn', `${((event.clientX - box.left) / box.width - 0.5) * 24}deg`)
    event.currentTarget.style.setProperty('--lean', `${(0.5 - (event.clientY - box.top) / box.height) * 8}deg`)
  }
  function rest(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.style.removeProperty('--turn')
    event.currentTarget.style.removeProperty('--lean')
  }
  return (
    <div className="spins" ref={area} onPointerMove={tilt} onPointerLeave={rest}>
      <div className="turntable">
        <Bottle name={name} imageUrl={imageUrl} photo="/bottle-clean.webp" />
        <canvas className="glass" ref={glass} aria-hidden="true" />
        <canvas className="wrap" ref={label} width="748" height="816" aria-hidden="true" />
      </div>
    </div>
  )
}
