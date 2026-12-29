import { useState, type FormEvent } from 'react'
import { saleFields, type Beer, type Sale, type SaleFields } from '../../shared/schema.ts'
import { ils } from '../api.ts'
import { errorText, save, useCollection } from './firebase.ts'

const STATUS: Record<Sale['status'], string> = { draft: 'טיוטה', open: 'פתוחה', closed: 'סגורה' }

export function Sales() {
  const sales = useCollection<Sale>('sales')
  const beers = useCollection<Beer>('beers')
  const [editing, setEditing] = useState<Sale | 'new'>()
  const [error, setError] = useState('')

  if (editing) {
    return <SaleForm sale={editing === 'new' ? undefined : editing} beers={beers.items ?? []} onClose={() => setEditing(undefined)} />
  }
  const setStatus = (sale: Sale, status: Sale['status']) =>
    save('sales', sale.id, { status }).then(() => setError(''), (e) => setError(errorText(e)))

  return (
    <>
      <div className="bar">
        <h1>מכירות</h1>
        <button className="primary" disabled={!beers.items?.length} onClick={() => setEditing('new')}>מכירה חדשה</button>
      </div>
      {beers.items?.length === 0 && <p>כדי לפתוח מכירה צריך קודם להוסיף בירה.</p>}
      {(error || sales.error) && <p className="error" role="alert">{error || sales.error}</p>}
      <ul className="rows">
        {sales.items?.map((sale) => (
          <li key={sale.id}>
            <div className="grow">
              <strong>{sale.beerName}</strong>
              <div className="hint">{STATUS[sale.status]}, הוזמנו {sale.sold} מתוך {sale.stock}, {ils(sale.priceIls)} לבקבוק</div>
            </div>
            <button onClick={() => setEditing(sale)}>עריכה</button>
            {sale.status === 'open' ? (
              <button className="danger" onClick={() => setStatus(sale, 'closed')}>סגירת המכירה</button>
            ) : (
              <button className="primary" onClick={() => setStatus(sale, 'open')}>פרסום באתר</button>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}

const fromBeer = (beer: Beer) => ({
  beerId: beer.id,
  beerName: beer.name,
  style: beer.style,
  abv: beer.abv,
  description: beer.description,
  labelImageUrl: beer.labelImageUrl,
})

function SaleForm({ sale, beers, onClose }: { sale?: Sale; beers: Beer[]; onClose: () => void }) {
  const [draft, setDraft] = useState<SaleFields>(
    () => sale ?? { ...fromBeer(beers[0]), priceIls: 20, bottleMl: 330, stock: 24, maxPerOrder: 6, pickupInfo: '', status: 'draft' },
  )
  const [error, setError] = useState('')
  const set = (changes: Partial<SaleFields>) => setDraft((d) => ({ ...d, ...changes }))

  async function submit(event: FormEvent) {
    event.preventDefault()
    const parsed = saleFields.safeParse(draft)
    if (!parsed.success) return setError(`יש לתקן: ${parsed.error.issues.map((i) => i.path.join('.')).join(', ')}`)
    try {
      // `sold` changes with every order, so an edit must never write it
      await save('sales', sale?.id, sale ? parsed.data : { ...parsed.data, sold: 0 })
      onClose()
    } catch (e) {
      setError(errorText(e))
    }
  }

  const number = (key: 'priceIls' | 'bottleMl' | 'stock' | 'maxPerOrder', label: string, min = 1) => (
    <label>
      {label}
      <input type="number" required min={min} step={key === 'priceIls' ? 'any' : 1} value={Number.isNaN(draft[key]) ? '' : draft[key]} onChange={(e) => set({ [key]: e.target.valueAsNumber })} />
    </label>
  )

  return (
    <form className="admin" onSubmit={submit}>
      <h1>{sale ? `מכירה: ${sale.beerName}` : 'מכירה חדשה'}</h1>
      <div className="fields">
        {!sale && (
          <label>
            בירה
            <select value={draft.beerId} onChange={(e) => set(fromBeer(beers.find((b) => b.id === e.target.value)!))}>
              {beers.map((beer) => <option key={beer.id} value={beer.id}>{beer.name}</option>)}
            </select>
          </label>
        )}
        {number('priceIls', 'מחיר לבקבוק (₪)')}
        {number('bottleMl', 'גודל בקבוק (מ״ל)')}
        {number('stock', 'בקבוקים למכירה', sale?.sold ?? 1)}
        {number('maxPerOrder', 'מקסימום להזמנה')}
        <label className="wide">
          תיאור
          <textarea rows={4} value={draft.description} onChange={(e) => set({ description: e.target.value })} />
        </label>
        <label className="wide">
          פרטי איסוף (הלקוחות רואים רק אחרי שהזמינו)
          <textarea rows={2} value={draft.pickupInfo} onChange={(e) => set({ pickupInfo: e.target.value })} />
        </label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="bar">
        <button className="primary">שמירה</button>
        <button type="button" onClick={onClose}>ביטול</button>
      </div>
    </form>
  )
}
