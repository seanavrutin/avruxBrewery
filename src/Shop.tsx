import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent } from 'react'
import { priceOf, savingOf } from '../shared/price.ts'
import type { PublicSale } from '../shared/schema.ts'
import { fetchSales, ils, submitOrder } from './api.ts'
import { Bottle } from './Bottle.tsx'
import { turnGlass } from './glass.ts'
import { Header } from './Header.tsx'
import { wrapLabel } from './label.ts'
import { palette } from './palette.ts'
import { spin } from './spin.ts'

export function Shop() {
  const [sales, setSales] = useState<PublicSale[]>()
  const [error, setError] = useState('')

  useEffect(() => {
    // The titles are measured, so their font has to be there first
    const font = document.fonts.load("700 100px 'Karantina'", 'בירה').catch(() => {})
    fetchSales()
      .then(async (list) => {
        await font
        setSales(list)
      })
      .catch((e: Error) => setError(e.message))
  }, [])

  return (
    <div className="shop themed" style={sales?.[0] && palette(sales[0])}>
      <Header />
      <main>
        {error && <p className="message" role="alert">{error}</p>}
        {!sales && !error && <p className="message">טוען…</p>}
        {sales?.length === 0 && (
          <section className="sale">
            <div className="poster">
              <div className="sale-title">
                <h1 style={titleFit('בקרוב')}>בקרוב</h1>
                <p className="description">אין כרגע בירה למכירה, הבאה עוד תוססת. כשהיא תהיה מוכנה, היא תופיע כאן.</p>
              </div>
              <Stage name="בקרוב" imageUrl="" />
            </div>
          </section>
        )}
        {sales?.map((sale) => <SaleSection key={sale.id} sale={sale} />)}
      </main>
      <footer>המכירה מגיל 18 ומעלה. אזהרה: צריכה מופרזת של אלכוהול מסכנת חיים ומזיקה לבריאות!</footer>
    </div>
  )
}

const pen = document.createElement('canvas').getContext('2d')!

/** Tells the stylesheet how wide the name is in ems, so any name fills the line without overflowing. Several words are split over two even lines. */
function titleFit(name: string) {
  pen.font = "700 100px 'Karantina', sans-serif"
  const width = (text: string) => pen.measureText(text).width / 100
  const words = name.trim().split(/\s+/)
  const splits = words.slice(1).map((_, i) => Math.max(width(words.slice(0, i + 1).join(' ')), width(words.slice(i + 1).join(' '))))
  return { '--ems': splits.length ? Math.min(...splits) : width(name), '--lines': splits.length ? 2 : 1 } as CSSProperties
}

/** The large bottle. The glass with its drops and cap, and the label over it, are redrawn as it turns. */
function Stage({ name, imageUrl, sale }: { name: string; imageUrl: string; sale?: PublicSale }) {
  const stage = useRef<HTMLDivElement>(null)
  const glass = useRef<HTMLCanvasElement>(null)
  const label = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = label.current!
    let cleanup: (() => void) | undefined
    let gone = false
    Promise.all([turnGlass(glass.current!), wrapLabel(canvas, name, imageUrl, sale)]).then(
      ([drawGlass, drawLabel]) => {
        if (gone) return
        cleanup = spin(stage.current!, () => canvas.clientWidth / 2, (turn) => {
          drawGlass(turn)
          drawLabel(turn)
          // Sways a little as it goes round, and stands as before when it is back at the front
          canvas.parentElement!.style.setProperty('--sway', `${Math.sin(turn) * 3.5}deg`)
        })
      },
      () => {}, // The still bottle underneath remains
    )
    return () => {
      gone = true
      cleanup?.()
    }
  }, [name, imageUrl, sale])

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
    <div className="stage spins" ref={stage} onPointerMove={tilt} onPointerLeave={rest}>
      <div className="turntable">
        <Bottle name={name} imageUrl={imageUrl} photo="/bottle-clean.webp" />
        <canvas className="glass" ref={glass} aria-hidden="true" />
        <canvas className="wrap" ref={label} width="748" height="1050" aria-hidden="true" />
      </div>
    </div>
  )
}

function SaleSection({ sale }: { sale: PublicSale }) {
  const max = Math.min(sale.maxPerOrder, sale.available)
  const [quantity, setQuantity] = useState(1)
  const dialog = useRef<HTMLDialogElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const [cardSeen, setCardSeen] = useState(false)
  const total = ils(priceOf(sale, quantity))
  const saving = savingOf(sale, quantity)
  const before = saving > 0 && <s aria-label="במקום">{ils(sale.priceIls * quantity)}</s>
  const bundle = sale.bundle && sale.bundle.bottles <= max ? sale.bundle : null
  const open = () => dialog.current?.showModal()
  const toCard = () => card.current?.scrollIntoView({
    block: 'center',
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  })
  // The first paragraph belongs to the first screen on a phone, the rest comes below it
  const [intro, ...more] = sale.description.trim().split(/\n+/)
  const tastes = Object.entries({ מרירות: sale.bitterness, גוף: sale.body, מתיקות: sale.sweetness }).filter(([, value]) => value !== null)

  // Until the card has been on screen, the phone's bottom bar leads to it instead of ordering a single bottle
  useEffect(() => {
    if (!card.current) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      setCardSeen(true)
      observer.disconnect()
    }, { threshold: 0.6 })
    observer.observe(card.current)
    return () => observer.disconnect()
  }, [])

  return (
    <section className="sale themed" style={palette(sale)}>
      <div className="poster">
        <div className="sale-title">
          <h1 dir="auto" style={titleFit(sale.beerName)}>{sale.beerName}</h1>
          <p className="facts">
            {sale.style && <><bdi>{sale.style}</bdi> · </>}
            {sale.abv !== null && <><bdi>{sale.abv}%</bdi> · </>}
            <bdi>{sale.bottleMl} מ״ל</bdi>
          </p>
          {intro && <p className="description" dir="auto">{intro}</p>}
        </div>
        <Stage name={sale.beerName} imageUrl={sale.labelImageUrl} sale={sale} />
      </div>
      <div className="sale-info">
        {more.length > 0 && <p className="description" dir="auto">{more.join('\n')}</p>}
        {tastes.length > 0 && (
          <ul className="tastes">
            {tastes.map(([label, value]) => (
              <li key={label}>
                {label}
                <meter min={0} max={10} value={value!} aria-label={label} />
              </li>
            ))}
          </ul>
        )}
        {sale.flavours.length > 0 && (
          <ul className="flavours">
            {sale.flavours.map((flavour) => <li key={flavour}>{flavour}</li>)}
          </ul>
        )}
      </div>
      {sale.available > 0 ? (
        <>
          <div className="order-card" ref={card}>
            {max <= 12 && <Bottles sale={sale} quantity={quantity} max={max} size={bundle?.bottles} />}
            {bundle && (
              <button type="button" className="bundle" aria-pressed={quantity >= bundle.bottles} onClick={() => setQuantity(bundle.bottles)}>
                <strong>מארז {bundle.bottles} ב־{ils(bundle.priceIls)}</strong>
                <span>חוסכים {ils(savingOf(sale, bundle.bottles))}</span>
              </button>
            )}
            <div className="quantity" role="group" aria-label="כמות בקבוקים">
              <button type="button" aria-label="פחות" disabled={quantity <= 1} onClick={() => setQuantity(quantity - 1)}>−</button>
              <output>{quantity}</output>
              <button type="button" aria-label="עוד" disabled={quantity >= max} onClick={() => setQuantity(quantity + 1)}>+</button>
              <p className="price"><strong>{before} {total}</strong> {saving > 0 ? `חסכתם ${ils(saving)}` : `${ils(sale.priceIls)} לבקבוק`}</p>
            </div>
            <button className="primary order-open" onClick={open}>להזמין</button>
            <p className="hint">נשארו {sale.available} בקבוקים, עד {sale.maxPerOrder} להזמנה</p>
          </div>
          <div className="buy-bar">
            {cardSeen ? (
              <>
                <strong>{before} {total}</strong>
                <button key="order" className="primary" onClick={open}>להזמין</button>
              </>
            ) : (
              <>
                <p><strong>{ils(sale.priceIls)}</strong> לבקבוק{bundle && <span>או {bundle.bottles} ב־{ils(bundle.priceIls)}</span>}</p>
                <button key="choose" className="primary" onClick={toCard}>
                  כמה בקבוקים?
                  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6" /></svg>
                </button>
              </>
            )}
          </div>
          <dialog ref={dialog} aria-label={`הזמנת ${sale.beerName}`}>
            <button className="close" type="button" aria-label="סגירה" onClick={() => dialog.current?.close()}>×</button>
            <h2>כמעט שלך</h2>
            <p>{quantity} × <bdi>{sale.beerName}</bdi>, {total}</p>
            <OrderForm sale={sale} quantity={quantity} />
          </dialog>
        </>
      ) : (
        <p className="order-card sold-out">אזל מהמלאי</p>
      )}
    </section>
  )
}

/** The chosen bottles. Enough of them for the special price are packed together in a carrier. */
function Bottles({ sale, quantity, max, size }: { sale: PublicSale; quantity: number; max: number; size?: number }) {
  const bottles = (count: number) =>
    Array.from({ length: count }, (_, i) => <Bottle key={i} name={sale.beerName} imageUrl={sale.labelImageUrl} />)
  const carriers = size ? Math.floor(quantity / size) : 0

  if (!size || !carriers) {
    return (
      <div className={size ? 'pack roomy' : 'pack'} aria-hidden="true">
        {bottles(max).map((bottle, i) => <span key={i} className={i < quantity ? 'full' : undefined}>{bottle}</span>)}
      </div>
    )
  }
  // One em is the width of a bottle. It depends on the limit, so nothing resizes as bottles are added
  const fit = Math.min(25, 280 / (max + Math.floor(max / size) + 1))
  const packed = carriers * size
  return (
    <div className="carriers" style={{ fontSize: fit }} aria-hidden="true">
      {Array.from({ length: carriers }, (_, i) => (
        <div key={i} className="carrier">
          {bottles(size)}
          <span className="carton"><b>מארז {size}</b></span>
        </div>
      ))}
      {max > packed && (
        <div className="loose">
          {bottles(max - packed).map((bottle, i) => <span key={packed + i} className={packed + i < quantity ? 'full' : undefined}>{bottle}</span>)}
        </div>
      )}
    </div>
  )
}

function OrderForm({ sale, quantity }: { sale: PublicSale; quantity: number }) {
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  // Stays the same across retries, so a lost response cannot create a second order.
  const [requestId] = useState(() => crypto.randomUUID())

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setSending(true)
    setError('')
    try {
      const { id } = await submitOrder({
        requestId,
        saleId: sale.id,
        quantity,
        name: String(form.get('name')),
        phone: String(form.get('phone')),
        note: String(form.get('note')),
        isAdult: true,
      })
      location.assign(`/order/${id}`)
    } catch (e) {
      setError((e as Error).message)
      setSending(false)
    }
  }

  return (
    <form className="order-form" onSubmit={submit}>
      <label>
        שם
        <input name="name" dir="auto" required minLength={2} maxLength={80} autoComplete="name" />
      </label>
      <label>
        טלפון
        <input name="phone" type="tel" dir="ltr" required maxLength={30} autoComplete="tel" placeholder="050-1234567" />
      </label>
      <label>
        הערה (לא חובה)
        <input name="note" dir="auto" maxLength={300} />
      </label>
      <label className="check">
        <input type="checkbox" required /> אני בן/בת 18 ומעלה
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={sending}>
        {sending ? 'שולח…' : `להזמין ב־${ils(priceOf(sale, quantity))}`}
      </button>
      <p className="hint">משלמים בביט או בפייבוקס בשלב הבא.</p>
    </form>
  )
}
