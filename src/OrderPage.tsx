import { useEffect, useState } from 'react'
import type { OrderStatus, PublicOrder } from '../shared/schema.ts'
import { fetchOrder, ils } from './api.ts'
import { Header } from './Header.tsx'
import { palette } from './palette.ts'

const TITLES: Record<OrderStatus, string> = {
  awaiting_payment: 'ההזמנה נשמרה. נשאר רק לשלם',
  paid: 'התשלום התקבל, תודה!',
  delivered: 'ההזמנה נמסרה. לחיים!',
  cancelled: 'ההזמנה בוטלה',
}

const STEPS = ['הוזמן', 'שולם', 'נמסר']
const reached = (status: OrderStatus) => (status === 'delivered' ? 2 : status === 'paid' ? 1 : 0)

export function OrderPage({ id }: { id: string }) {
  const [order, setOrder] = useState<PublicOrder>()
  const [error, setError] = useState('')

  useEffect(() => {
    fetchOrder(id).then(setOrder, (e: Error) => setError(e.message))
  }, [id])

  return (
    <div className="shop themed" style={order && palette(order)}>
      <Header />
      <main className="order-page">
        {error && <p className="message" role="alert">{error}</p>}
        {!order && !error && <p className="message">טוען…</p>}
        {order && (
          <>
            <h1>{TITLES[order.status]}</h1>
            {order.status !== 'cancelled' && (
              <ol className="track">
                {STEPS.map((step, i) => (
                  <li key={step} className={i <= reached(order.status) ? 'done' : undefined} aria-current={i === reached(order.status) ? 'step' : undefined}>
                    {step}
                  </li>
                ))}
              </ol>
            )}
            <dl>
              <div><dt>בירה</dt><dd dir="auto">{order.beerName}</dd></div>
              <div><dt>כמות</dt><dd>{order.quantity}</dd></div>
              <div><dt>סכום</dt><dd>{ils(order.totalIls)}</dd></div>
              {order.status !== 'awaiting_payment' && <div><dt>קוד הזמנה</dt><dd dir="ltr">{order.code}</dd></div>}
            </dl>
            {order.status === 'awaiting_payment' && <Payment order={order} />}
            {order.status !== 'cancelled' && order.pickupInfo && (
              <section>
                <h2>איסוף</h2>
                <p className="description">{order.pickupInfo}</p>
              </section>
            )}
            <p className="hint">שמרו את הקישור לדף הזה: כאן אפשר לראות מתי התשלום אושר.</p>
          </>
        )}
      </main>
    </div>
  )
}

function Payment({ order }: { order: PublicOrder }) {
  const { bitPhone, payboxUrl } = order.payment
  const [copied, setCopied] = useState(false)

  return (
    <section className="payment">
      <h2>תשלום של {ils(order.totalIls)}</h2>
      <p>
        כתבו את הקוד הזה בהערה להעברה. נאשר את ההזמנה אחרי שנראה את התשלום.
      </p>
      <p className="code" dir="ltr">{order.code}</p>
      {bitPhone && (
        <div className="pay-option">
          <span>ביט למספר <bdi><strong>{bitPhone}</strong></bdi></span>
          <button type="button" onClick={() => navigator.clipboard.writeText(bitPhone).then(() => setCopied(true), () => {})}>
            {copied ? 'הועתק' : 'העתקת המספר'}
          </button>
        </div>
      )}
      {payboxUrl && (
        <div className="pay-option">
          <span>פייבוקס</span>
          <a className="button" href={payboxUrl} target="_blank" rel="noreferrer">לתשלום בפייבוקס</a>
        </div>
      )}
      {!bitPhone && !payboxUrl && <p>ניצור איתכם קשר בטלפון לגבי התשלום.</p>}
    </section>
  )
}
