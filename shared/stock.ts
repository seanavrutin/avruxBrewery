import type { Order, OrderStatus, Sale } from './schema.ts'

/** Bottles sold after moving an order to `next`. Cancelling returns bottles; un-cancelling takes them again. */
export function soldAfterStatusChange(
  sale: Pick<Sale, 'sold' | 'stock'>,
  order: Pick<Order, 'status' | 'quantity'>,
  next: OrderStatus,
): number {
  const held = order.status === 'cancelled' ? 0 : order.quantity
  const willHold = next === 'cancelled' ? 0 : order.quantity
  const sold = sale.sold - held + willHold
  if (willHold > held && sold > sale.stock) throw new Error('Not enough bottles left to restore this order')
  return Math.max(0, sold)
}
