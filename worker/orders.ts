import type { Order, OrderRequest, OrderStatus, PublicOrder, PublicSale, Sale, Settings } from '../shared/schema.ts'
import { lookOf } from '../shared/schema.ts'
import { priceOf } from '../shared/price.ts'
import { soldAfterStatusChange } from '../shared/stock.ts'
import type { Firestore } from './firestore.ts'

/** An expected refusal; `code` is translated to Hebrew by the site. */
export class OrderError extends Error {
  code: 'sale_closed' | 'not_enough_stock' | 'too_many'
  constructor(code: OrderError['code']) {
    super(code)
    this.code = code
  }
}

export async function listOpenSales(db: Firestore): Promise<PublicSale[]> {
  const sales = (await db.list('sales', ['status', 'open'])) as Sale[]
  return sales.map((sale) => ({
    id: sale.id,
    beerName: sale.beerName,
    style: sale.style,
    abv: sale.abv,
    description: sale.description,
    labelImageUrl: sale.labelImageUrl,
    priceIls: sale.priceIls,
    bundle: sale.bundle ?? null,
    bottleMl: sale.bottleMl,
    maxPerOrder: sale.maxPerOrder,
    available: Math.max(0, sale.stock - sale.sold),
    ...lookOf(sale),
  }))
}

/** Reserves stock and records the order. Repeating a requestId returns the original order. */
export function placeOrder(db: Firestore, request: OrderRequest): Promise<string> {
  return db.transaction(async (get) => {
    const id = request.requestId
    if (await get(`orders/${id}`)) return { result: id, writes: [] }

    const sale = (await get(`sales/${request.saleId}`)) as Sale | null
    if (sale?.status !== 'open') throw new OrderError('sale_closed')
    if (request.quantity > sale.maxPerOrder) throw new OrderError('too_many')
    if (sale.sold + request.quantity > sale.stock) throw new OrderError('not_enough_stock')

    const now = new Date().toISOString()
    const order: Omit<Order, 'id'> = {
      code: id.replaceAll('-', '').slice(0, 6).toUpperCase(),
      saleId: sale.id,
      beerName: sale.beerName,
      quantity: request.quantity,
      totalIls: priceOf(sale, request.quantity),
      name: request.name,
      phone: request.phone,
      note: request.note,
      status: 'awaiting_payment',
      createdAt: now,
      updatedAt: now,
    }
    return {
      result: id,
      writes: [
        { path: `orders/${id}`, data: order, mode: 'create' },
        { path: `sales/${sale.id}`, data: { sold: sale.sold + request.quantity }, mode: 'update' },
      ],
    }
  })
}

/** What someone holding the unguessable order link may see: no name or phone. */
export async function getPublicOrder(db: Firestore, id: string): Promise<PublicOrder | null> {
  const order = (await db.get(`orders/${id}`)) as Order | null
  if (!order) return null
  const [sale, settings] = await Promise.all([db.get(`sales/${order.saleId}`), db.get('settings/payment')])
  const { pageColour, labelColour } = lookOf((sale ?? {}) as Partial<Sale>)
  return {
    id: order.id,
    code: order.code,
    beerName: order.beerName,
    quantity: order.quantity,
    totalIls: order.totalIls,
    status: order.status,
    pickupInfo: sale?.pickupInfo ?? '',
    pageColour,
    labelColour,
    payment: { bitPhone: '', payboxUrl: '', ...(settings as Partial<Settings> | null) },
  }
}

export function setOrderStatus(db: Firestore, id: string, status: OrderStatus): Promise<Order> {
  return db.transaction(async (get) => {
    const order = (await get(`orders/${id}`)) as Order | null
    if (!order) throw new Error(`No order with id ${id}`)
    const sale = (await get(`sales/${order.saleId}`)) as Sale | null
    const updatedAt = new Date().toISOString()
    const writes = [{ path: `orders/${id}`, data: { status, updatedAt }, mode: 'update' as const }]
    if (!sale) return { result: { ...order, status, updatedAt }, writes }
    const sold = soldAfterStatusChange(sale, order, status)
    return {
      result: { ...order, status, updatedAt },
      writes: [...writes, { path: `sales/${sale.id}`, data: { sold }, mode: 'update' as const }],
    }
  })
}
