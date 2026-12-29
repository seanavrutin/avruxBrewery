import { useEffect, useState, type FormEvent } from 'react'
import type { PublicSale } from '../shared/schema.ts'
import { fetchSales, ils, submitOrder } from './api.ts'
import { Bottle } from './Bottle.tsx'
import { Header } from './Header.tsx'

export function Shop() {
  const [sales, setSales] = useState<PublicSale[]>()
  const [error, setError] = useState('')

  useEffect(() => {
    fetchSales().then(setSales, (e: Error) => setError(e.message))
  }, [])

  return (
    <>
      <Header />
      <main>
        {error && <p className="message" role="alert">{error}</p>}
        {!sales && !error && <p className="message">טוען…</p>}
        {sales?.length === 0 && (
          <section className="empty">
            <h1>הבירה הבאה עוד תוססת</h1>
            <p>אין כרגע בירה למכירה. כשהאצווה הבאה תהיה מוכנה, היא תופיע כאן.</p>
          </section>
        )}
        {sales?.map((sale) => <SaleSection key={sale.id} sale={sale} />)}
      </main>
      <footer>המכירה מגיל 18 ומעלה. אזהרה: צריכה מופרזת של אלכוהול מסכנת חיים ומזיקה לבריאות!</footer>
    </>
  )
}

function SaleSection({ sale }: { sale: PublicSale }) {
  return (
    <section className="sale">
      <Bottle name={sale.beerName} style={sale.style} imageUrl={sale.labelImageUrl} />
      <div className="sale-body">
        <h1>{sale.beerName}</h1>
        <p className="facts">
          {sale.style && <span>{sale.style}</span>}
          {sale.abv !== null && <span>{sale.abv}% אלכוהול</span>}
          <span>{sale.bottleMl} מ״ל</span>
        </p>
        {sale.description && <p className="description">{sale.description}</p>}
        <p className="price">
          {ils(sale.priceIls)} <small>לבקבוק</small>
        </p>
        {sale.available > 0 ? <OrderForm sale={sale} /> : <p className="sold-out">אזל מהמלאי</p>}
      </div>
    </section>
  )
}

function OrderForm({ sale }: { sale: PublicSale }) {
  const max = Math.min(sale.maxPerOrder, sale.available)
  const [quantity, setQuantity] = useState(1)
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
      <div className="quantity" role="group" aria-label="כמות בקבוקים">
        <button type="button" aria-label="פחות" disabled={quantity <= 1} onClick={() => setQuantity(quantity - 1)}>−</button>
        <output>{quantity}</output>
        <button type="button" aria-label="עוד" disabled={quantity >= max} onClick={() => setQuantity(quantity + 1)}>+</button>
        <span>נשארו {sale.available}, עד {sale.maxPerOrder} להזמנה</span>
      </div>
      <label>
        שם
        <input name="name" required minLength={2} maxLength={80} autoComplete="name" />
      </label>
      <label>
        טלפון
        <input name="phone" type="tel" dir="ltr" required maxLength={30} autoComplete="tel" placeholder="050-1234567" />
      </label>
      <label className="wide">
        הערה (לא חובה)
        <input name="note" maxLength={300} />
      </label>
      <label className="check wide">
        <input type="checkbox" required /> אני בן/בת 18 ומעלה
      </label>
      {error && <p className="error wide" role="alert">{error}</p>}
      <button className="primary wide" disabled={sending}>
        {sending ? 'שולח…' : `להזמין ב־${ils(quantity * sale.priceIls)}`}
      </button>
      <p className="hint wide">משלמים בביט או בפייבוקס בשלב הבא.</p>
    </form>
  )
}
