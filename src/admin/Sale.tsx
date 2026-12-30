import { useState, type FormEvent } from 'react'
import { bundleProblem, priceOf, savingOf } from '../../shared/price.ts'
import { lookOf, saleFields, type Beer, type BeerFields, type Order, type Sale as SaleDoc, type SaleFields } from '../../shared/schema.ts'
import { ils } from '../api.ts'
import { Stage } from '../Stage.tsx'
import { save } from './firebase.ts'
import { Orders } from './Orders.tsx'
import { Back, Hero, Icon, problems, SaveBar, type Act, type Collection } from './parts.tsx'
import { leaveTo, setUnsaved } from './route.ts'

const LABELS = { priceIls: 'מחיר', bundle: 'מחיר מיוחד', bottleMl: 'גודל בקבוק', stock: 'כמות', maxPerOrder: 'מקסימום להזמנה', pickupInfo: 'פרטי איסוף' }

type Props = { sales: Collection<SaleDoc>; orders: Collection<Order>; beers?: Beer[]; act: Act }

/** Usually one beer is on sale at a time, so the sale and its orders share a screen. */
export function Sale({ sales, orders, beers, act }: Props) {
  const all = sales.items ?? []
  const open = all.filter((s) => s.status === 'open')
  const current = open.length ? open : all.filter((s) => s.status === 'draft').slice(0, 1)
  const others = all.filter((s) => !current.includes(s))

  return (
    <>
      {!current.length && <h1>מכירה</h1>}
      {sales.error && <p className="error" role="alert">{sales.error}</p>}
      {!sales.items && !sales.error && <p className="message">טוען…</p>}
      {current.map((sale) => <Current key={sale.id} sale={sale} act={act} />)}
      {sales.items && beers && !current.length && (
        <div className="nothing">
          <p>אין מכירה פעילה.</p>
          <a className="button primary" href={beers.length ? '#sale/new' : '#beers/new'}>{beers.length ? 'מכירה חדשה' : 'הוספת בירה ראשונה'}</a>
        </div>
      )}
      <Orders orders={orders} sales={all} act={act} />
      {(others.length > 0 || current.length > 0) && (
        <>
          <h2>מכירות אחרות</h2>
          <div className="group">
            {others.map((sale) => (
              <a key={sale.id} className="row" href={`#sale/${sale.id}`}>
                <span className="grow"><bdi>{sale.beerName}</bdi></span>
                <span className="hint">{sale.status === 'draft' ? 'טיוטה' : `נמכרו ${sale.sold}`}</span>
                <Icon name="open" />
              </a>
            ))}
            {!!beers?.length && current.length > 0 && <a className="row accent" href="#sale/new">מכירה חדשה <Icon name="plus" /></a>}
          </div>
        </>
      )}
    </>
  )
}

function Current({ sale, act }: { sale: SaleDoc; act: Act }) {
  return (
    <>
      <Hero look={sale} className="selling">
        <Stage name={sale.beerName} imageUrl={sale.labelImageUrl} sale={sale} />
        <div>
          <h1><bdi>{sale.beerName}</bdi></h1>
          <p className="left"><strong>{Math.max(0, sale.stock - sale.sold)}</strong> נשארו מתוך {sale.stock}</p>
          <meter min={0} max={sale.stock || 1} value={sale.sold} aria-label="בקבוקים שהוזמנו" />
          <p>{ils(sale.priceIls)} לבקבוק{sale.bundle && <>, {sale.bundle.bottles} ב־{ils(sale.bundle.priceIls)}</>}</p>
        </div>
      </Hero>
      <div className="group">
        <Published sale={sale} act={act} />
        <a className="row" href={`#sale/${sale.id}`}>מחיר, כמות ואיסוף <Icon name="open" /></a>
      </div>
    </>
  )
}

function Published({ sale, act }: { sale: SaleDoc; act: Act }) {
  const open = sale.status === 'open'
  const toggle = () =>
    act(
      () => save('sales', sale.id, { status: open ? 'closed' : 'open' }),
      open ? 'המכירה נסגרה' : 'המכירה באתר, אפשר להזמין',
      () => save('sales', sale.id, { status: sale.status }),
    )
  return (
    <label className="row">
      פתוחה להזמנות באתר
      <input type="checkbox" role="switch" checked={open} onChange={toggle} />
    </label>
  )
}

/** What a sale copies from its beer. */
export const saleDetails = (beer: BeerFields) => ({
  beerName: beer.name,
  style: beer.style,
  abv: beer.abv,
  description: beer.description,
  labelImageUrl: beer.labelImageUrl,
  ...lookOf(beer),
})
const fromBeer = (beer: Beer) => ({ beerId: beer.id, ...saleDetails(beer) })

export function SaleForm({ sale, beers, beerId, act }: { sale?: SaleDoc; beers: Beer[]; beerId?: string; act: Act }) {
  const [draft, setDraft] = useState<SaleFields>(() =>
    sale
      ? { ...sale, ...lookOf(sale), bundle: sale.bundle ?? null }
      : { ...fromBeer(beers.find((b) => b.id === beerId) ?? beers[0]), priceIls: 20, bundle: null, bottleMl: 330, stock: 24, maxPerOrder: 6, pickupInfo: '', status: 'draft' },
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [changed, setChanged] = useState(!sale)
  const set = (changes: Partial<SaleFields>) => {
    setUnsaved(true)
    setChanged(true)
    setDraft((d) => ({ ...d, ...changes }))
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const parsed = saleFields.safeParse(draft)
    if (!parsed.success) return setError(problems(parsed.error, LABELS))
    const problem = bundleProblem(parsed.data)
    if (problem) return setError(problem === 'over_max' ? 'במחיר המיוחד יש יותר בקבוקים מהמקסימום להזמנה.' : 'המחיר המיוחד לא זול יותר מקנייה רגילה.')
    setError('')
    setBusy(true)
    const { priceIls, bundle, bottleMl, stock, maxPerOrder, pickupInfo } = parsed.data
    // `sold` changes with every order, so an edit must never write it
    const data = sale ? { priceIls, bundle, bottleMl, stock, maxPerOrder, pickupInfo } : { ...parsed.data, sold: 0 }
    const saved = await act(() => save('sales', sale?.id, data), sale ? 'המכירה נשמרה' : 'המכירה מוכנה. עכשיו אפשר לפתוח אותה באתר')
    setBusy(false)
    if (!saved) return
    setUnsaved(false)
    leaveTo('sale')
  }

  const number = (key: 'priceIls' | 'bottleMl' | 'stock' | 'maxPerOrder', label: string, min = 1) => (
    <label>
      {label}
      <input type="number" inputMode={key === 'priceIls' ? 'decimal' : 'numeric'} required min={min} step={key === 'priceIls' ? 'any' : 1} value={Number.isNaN(draft[key]) ? '' : draft[key]} onChange={(e) => set({ [key]: e.target.valueAsNumber })} />
    </label>
  )

  const { bundle } = draft
  const bundleNumber = (key: 'bottles' | 'priceIls', label: string) => (
    <label>
      {label}
      <input type="number" inputMode={key === 'priceIls' ? 'decimal' : 'numeric'} required min={key === 'priceIls' ? 1 : 2} step={key === 'priceIls' ? 'any' : 1} value={Number.isNaN(bundle![key]) ? '' : bundle![key]} onChange={(e) => set({ bundle: { ...bundle!, [key]: e.target.valueAsNumber } })} />
    </label>
  )
  // A starting point of about 15% off
  const suggested = () => {
    const bottles = Math.max(2, Math.min(4, draft.maxPerOrder || 4))
    return { bottles, priceIls: Math.max(1, Math.round((draft.priceIls || 20) * bottles * 0.85)) }
  }

  return (
    <form className="edit" onSubmit={submit}>
      <Hero look={draft}>
        <Back to="sale" />
        <Stage name={draft.beerName} imageUrl={draft.labelImageUrl} sale={draft} />
        <h1><bdi>{draft.beerName}</bdi></h1>
      </Hero>
      <div className="group">
        {!sale && (
          <label>
            בירה
            <select value={draft.beerId} onChange={(e) => set(fromBeer(beers.find((b) => b.id === e.target.value)!))}>
              {beers.map((beer) => <option key={beer.id} value={beer.id}>{beer.name}</option>)}
            </select>
          </label>
        )}
        {number('priceIls', 'מחיר לבקבוק (₪)')}
        {number('stock', 'בקבוקים למכירה', Math.max(1, sale?.sold ?? 1))}
        {number('maxPerOrder', 'מקסימום להזמנה')}
        {number('bottleMl', 'גודל בקבוק (מ״ל)')}
      </div>
      <h2>מחיר מיוחד</h2>
      <div className="group">
        <label className="row">
          כמה בקבוקים במחיר מוזל
          <input type="checkbox" role="switch" checked={!!bundle} onChange={() => set({ bundle: bundle ? null : suggested() })} />
        </label>
        {bundle && bundleNumber('bottles', 'כמה בקבוקים ביחד')}
        {bundle && bundleNumber('priceIls', 'מחיר לכולם ביחד (₪)')}
      </div>
      {bundle && savingOf(draft, bundle.bottles) > 0 && (
        <p className="hint">
          הלקוח חוסך {ils(savingOf(draft, bundle.bottles))}. בקבוק נוסף עולה מחיר רגיל, למשל {bundle.bottles + 1} בקבוקים ב־{ils(priceOf(draft, bundle.bottles + 1))}.
        </p>
      )}
      <h2>איסוף</h2>
      <div className="group">
        <textarea dir="auto" aria-label="פרטי איסוף" placeholder="איפה ומתי אוספים" value={draft.pickupInfo} onChange={(e) => set({ pickupInfo: e.target.value })} />
      </div>
      <p className="hint">הלקוחות רואים את פרטי האיסוף רק אחרי שהזמינו.</p>
      {sale && sale.status !== 'open' && <div className="group"><Published sale={sale} act={act} /></div>}
      <SaveBar shown={changed} busy={busy} error={error} />
    </form>
  )
}
