import { useState } from 'react'
import { ORDER_STATUSES, type Order, type OrderStatus } from '../../shared/schema.ts'
import { ils } from '../api.ts'
import { changeOrderStatus, errorText, useCollection } from './firebase.ts'

const STATUS: Record<OrderStatus, string> = {
  awaiting_payment: 'ממתינה לתשלום',
  paid: 'שולמה',
  delivered: 'נמסרה',
  cancelled: 'בוטלה',
}

export function Orders() {
  const { items, error } = useCollection<Order>('orders')
  const [failure, setFailure] = useState('')

  return (
    <>
      <h1>הזמנות</h1>
      {(failure || error) && <p className="error" role="alert">{failure || error}</p>}
      {items?.length === 0 && <p>עוד אין הזמנות.</p>}
      <ul className="rows">
        {items?.map((order) => (
          <li key={order.id}>
            <div className="grow">
              <strong>{order.name}</strong> <a href={`tel:${order.phone}`}><bdi>{order.phone}</bdi></a>
              <div>{order.quantity} × {order.beerName}, {ils(order.totalIls)}</div>
              {order.note && <div>„{order.note}”</div>}
              <div className="hint">קוד <bdi>{order.code}</bdi>, {new Date(order.createdAt).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })}</div>
            </div>
            <select
              aria-label={`מצב ההזמנה של ${order.name}`}
              value={order.status}
              onChange={(e) => changeOrderStatus(order.id, e.target.value as OrderStatus).then(() => setFailure(''), (e) => setFailure(errorText(e)))}
            >
              {ORDER_STATUSES.map((s) => <option key={s} value={s}>{STATUS[s]}</option>)}
            </select>
          </li>
        ))}
      </ul>
    </>
  )
}
