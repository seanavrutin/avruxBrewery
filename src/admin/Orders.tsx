import { useEffect, useRef, useState } from 'react'
import { ORDER_STATUSES, type Order, type OrderStatus, type Sale } from '../../shared/schema.ts'
import { ils } from '../api.ts'
import { changeOrderStatus } from './firebase.ts'
import { Icon, type Act, type Collection } from './parts.tsx'

const STATUS: Record<OrderStatus, string> = {
  awaiting_payment: 'ממתינה לתשלום',
  paid: 'שולמה',
  delivered: 'נמסרה',
  cancelled: 'בוטלה',
}
/** The usual next step has a button in the list; everything else is in the order's sheet. */
const NEXT: Partial<Record<OrderStatus, { status: OrderStatus; label: string }>> = {
  awaiting_payment: { status: 'paid', label: 'שולם' },
  paid: { status: 'delivered', label: 'נמסר' },
}

export function Orders({ orders, sales, act }: { orders: Collection<Order>; sales: Sale[]; act: Act }) {
  const [openId, setOpenId] = useState<string>()
  const [busy, setBusy] = useState(false)
  const items = orders.items ?? []
  const waiting = items.filter((o) => o.status === 'awaiting_payment')
  const paid = items.filter((o) => o.status === 'paid')
  const done = items.filter((o) => o.status === 'delivered' || o.status === 'cancelled')
  const selected = items.find((o) => o.id === openId)
  // The beer is worth naming only when orders are for different ones
  const mixed = sales.filter((s) => s.status === 'open').length > 1 || new Set([...waiting, ...paid].map((o) => o.saleId)).size > 1

  const change = async (order: Order, status: OrderStatus) => {
    setBusy(true)
    await act(() => changeOrderStatus(order.id, status), `${order.name}: ${STATUS[status]}`, () => changeOrderStatus(order.id, order.status))
    setBusy(false)
  }

  const list = (rows: Order[], history = false) => (
    <ul className="group">
      {rows.map((order) => {
        const next = NEXT[order.status]
        return (
          <li key={order.id} className="order">
            <button className="row" onClick={() => setOpenId(order.id)}>
              <span className="grow">
                <bdi>{order.name}</bdi>
                <span className="hint">
                  {order.quantity === 1 ? 'בקבוק אחד' : `${order.quantity} בקבוקים`}{(mixed || history) && <> <bdi>{order.beerName}</bdi></>} · {ils(order.totalIls)}
                </span>
                {order.note && !history && <span className="hint note" dir="auto">{order.note}</span>}
              </span>
              {history && <span className="hint">{STATUS[order.status]}</span>}
            </button>
            {next && <button className="step" disabled={busy} aria-label={`${next.label}: ${order.name}`} onClick={() => change(order, next.status)}>{next.label}</button>}
          </li>
        )
      })}
    </ul>
  )

  return (
    <>
      {orders.error && <p className="error" role="alert">{orders.error}</p>}
      {waiting.length > 0 && <><h2>מחכים לתשלום <span>{ils(waiting.reduce((sum, o) => sum + o.totalIls, 0))}</span></h2>{list(waiting)}</>}
      {paid.length > 0 && <><h2>שילמו, צריך למסור <span>{paid.reduce((sum, o) => sum + o.quantity, 0)} בקבוקים</span></h2>{list(paid)}</>}
      {orders.items && !waiting.length && !paid.length && <><h2>הזמנות</h2><div className="group"><p className="row hint">אין הזמנות שמחכות לטיפול.</p></div></>}
      {done.length > 0 && <details><summary>הזמנות שהסתיימו ({done.length})</summary>{list(done, true)}</details>}
      {selected && (
        <OrderSheet
          order={selected}
          busy={busy}
          onChange={(status) => { setOpenId(undefined); change(selected, status) }}
          onClose={() => setOpenId(undefined)}
        />
      )}
    </>
  )
}

function OrderSheet({ order, busy, onChange, onClose }: { order: Order; busy: boolean; onChange: (status: OrderStatus) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current!.showModal(), [])

  return (
    <dialog ref={dialog} className="sheet" aria-label={`ההזמנה של ${order.name}`} onClose={onClose} onClick={(e) => e.target === dialog.current && onClose()}>
      <div>
        <button className="close" aria-label="סגירה" onClick={onClose}><Icon name="remove" /></button>
        <h1><bdi>{order.name}</bdi></h1>
        <p>{order.quantity} × <bdi>{order.beerName}</bdi>, {ils(order.totalIls)}</p>
        {order.note && <p className="note" dir="auto">{order.note}</p>}
        <p className="hint">
          קוד <bdi>{order.code}</bdi> · {new Date(order.createdAt).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })}
        </p>
        <div className="contact">
          <a className="button" href={`tel:${order.phone}`}><Icon name="phone" />חיוג</a>
          {order.phone.startsWith('05') && (
            <a className="button" href={`https://wa.me/972${order.phone.slice(1)}`} target="_blank" rel="noreferrer"><Icon name="chat" />וואטסאפ</a>
          )}
        </div>
        <div className="group">
          {ORDER_STATUSES.map((status) => (
            <button key={status} className={status === 'cancelled' ? 'row danger' : 'row'} aria-pressed={order.status === status} disabled={busy || order.status === status} onClick={() => onChange(status)}>
              {STATUS[status]}{order.status === status && <Icon name="done" />}
            </button>
          ))}
        </div>
      </div>
    </dialog>
  )
}
