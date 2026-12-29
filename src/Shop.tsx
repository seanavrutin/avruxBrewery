import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent } from 'react'
import type { PublicSale } from '../shared/schema.ts'
import { fetchSales, ils, submitOrder } from './api.ts'
import { Bottle } from './Bottle.tsx'
import { Header } from './Header.tsx'
import { palette } from './palette.ts'

export function Shop() {
  const [sales, setSales] = useState<PublicSale[]>()
  const [error, setError] = useState('')

  useEffect(() => {
    fetchSales().then(setSales, (e: Error) => setError(e.message))
  }, [])

  return (
    <div className="shop themed" style={sales?.[0] && palette(sales[0])}>
      <Header />
      <main>
        {error && <p className="message" role="alert">{error}</p>}
        {!sales && !error && <p className="message">טוען…</p>}
        {sales?.length === 0 && (
          <section className="sale">
            <div className="sale-info">
              <h1 style={titleFit('בקרוב')}>בקרוב</h1>
              <p className="description">אין כרגע בירה למכירה, הבאה עוד תוססת. כשהיא תהיה מוכנה, היא תופיע כאן.</p>
            </div>
            <Stage name="בקרוב" imageUrl="" />
          </section>
        )}
        {sales?.map((sale) => <SaleSection key={sale.id} sale={sale} />)}
      </main>
      <footer>המכירה מגיל 18 ומעלה. אזהרה: צריכה מופרזת של אלכוהול מסכנת חיים ומזיקה לבריאות!</footer>
    </div>
  )
}

/** Tells the stylesheet how many letters must fit on a line, so any name fills the width without overflowing. */
const titleFit = (name: string) =>
  ({ '--letters': Math.max(4, name.length / 3, ...name.split(/\s+/).map((word) => word.length)) }) as CSSProperties

function Stage({ name, imageUrl }: { name: string; imageUrl: string }) {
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
    <div className="stage" onPointerMove={tilt} onPointerLeave={rest}>
      <Bottle name={name} imageUrl={imageUrl} />
    </div>
  )
}

function SaleSection({ sale }: { sale: PublicSale }) {
  const max = Math.min(sale.maxPerOrder, sale.available)
  const [quantity, setQuantity] = useState(1)
  const dialog = useRef<HTMLDialogElement>(null)
  const total = ils(quantity * sale.priceIls)
  const open = () => dialog.current?.showModal()
  const tastes = Object.entries({ מרירות: sale.bitterness, גוף: sale.body, מתיקות: sale.sweetness }).filter(([, value]) => value !== null)

  return (
    <section className="sale themed" style={palette(sale)}>
      <div className="sale-info">
        <h1 dir="auto" style={titleFit(sale.beerName)}>{sale.beerName}</h1>
        <p className="facts">
          {sale.style && <><bdi>{sale.style}</bdi> · </>}
          {sale.abv !== null && <><bdi>{sale.abv}%</bdi> · </>}
          <bdi>{sale.bottleMl} מ״ל</bdi>
        </p>
        {sale.description && <p className="description" dir="auto">{sale.description}</p>}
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
      <Stage name={sale.beerName} imageUrl={sale.labelImageUrl} />
      {sale.available > 0 ? (
        <>
          <div className="order-card">
            {max <= 12 && (
              <div className="pack" aria-hidden="true">
                {Array.from({ length: max }, (_, i) => (
                  <span key={i} className={i < quantity ? 'full' : undefined}>
                    <Bottle name={sale.beerName} imageUrl={sale.labelImageUrl} />
                  </span>
                ))}
              </div>
            )}
            <div className="quantity" role="group" aria-label="כמות בקבוקים">
              <button type="button" aria-label="פחות" disabled={quantity <= 1} onClick={() => setQuantity(quantity - 1)}>−</button>
              <output>{quantity}</output>
              <button type="button" aria-label="עוד" disabled={quantity >= max} onClick={() => setQuantity(quantity + 1)}>+</button>
              <p className="price"><strong>{total}</strong> {ils(sale.priceIls)} לבקבוק</p>
            </div>
            <button className="primary order-open" onClick={open}>להזמין</button>
            <p className="hint">נשארו {sale.available} בקבוקים, עד {sale.maxPerOrder} להזמנה</p>
          </div>
          <div className="buy-bar">
            <strong>{total}</strong>
            <button className="primary" onClick={open}>להזמין</button>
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
        {sending ? 'שולח…' : `להזמין ב־${ils(quantity * sale.priceIls)}`}
      </button>
      <p className="hint">משלמים בביט או בפייבוקס בשלב הבא.</p>
    </form>
  )
}
