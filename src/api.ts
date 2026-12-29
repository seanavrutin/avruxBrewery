import type { OrderRequest, PublicOrder, PublicSale } from '../shared/schema.ts'

const MESSAGES: Record<string, string> = {
  sale_closed: 'המכירה נסגרה.',
  not_enough_stock: 'לא נשארו מספיק בקבוקים. רעננו את הדף כדי לראות כמה נשארו.',
  too_many: 'הכמות גדולה מהמותר להזמנה אחת.',
  rate_limited: 'יותר מדי ניסיונות. נסו שוב בעוד דקה.',
  invalid: 'בדקו שהשם ומספר הטלפון נכונים.',
  not_found: 'ההזמנה לא נמצאה. בדקו שהקישור מלא.',
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api/${path}`, body ? { method: 'POST', body: JSON.stringify(body) } : undefined)
  } catch {
    throw new Error('אין חיבור לאינטרנט. נסו שוב.')
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(MESSAGES[data.error] ?? 'משהו השתבש אצלנו. נסו שוב בעוד רגע.')
  return data
}

export const fetchSales = () => call<PublicSale[]>('sales')
export const fetchOrder = (id: string) => call<PublicOrder>(`orders/${encodeURIComponent(id)}`)
export const submitOrder = (order: OrderRequest) => call<{ id: string }>('orders', order)

export const ils = (amount: number) =>
  new Intl.NumberFormat('he-IL', { style: 'currency', currency: 'ILS', maximumFractionDigits: amount % 1 ? 2 : 0 }).format(amount)
