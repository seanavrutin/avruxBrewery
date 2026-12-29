import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, type User } from 'firebase/auth'
import { useCallback, useEffect, useState } from 'react'
import type { Beer, Order, Sale } from '../../shared/schema.ts'
import { BeerForm, Beers } from './Beers.tsx'
import { auth, errorText, useCollection } from './firebase.ts'
import { Icon, type Act } from './parts.tsx'
import { useRoute } from './route.ts'
import { Sale as SaleScreen, SaleForm } from './Sale.tsx'
import { Settings } from './Settings.tsx'

const TABS = { beers: 'בירות', sale: 'מכירה', settings: 'הגדרות' }
type Tab = keyof typeof TABS

export default function Admin() {
  const [user, setUser] = useState<User | null>()
  const [error, setError] = useState('')

  useEffect(() => onAuthStateChanged(auth, setUser), [])
  useEffect(() => document.querySelector('meta[name=theme-color]')?.setAttribute('content', '#f4f3f0'), [])

  if (user) return <Panel />
  return (
    <main className="admin-page">
      {user === undefined ? <p className="message">טוען…</p> : (
        <div className="sign-in">
          <a href="/" className="brand" dir="ltr">Avrux Brewery</a>
          <h1>ניהול המבשלה</h1>
          <button className="primary" onClick={() => signInWithPopup(auth, new GoogleAuthProvider()).catch((e) => setError(errorText(e)))}>
            כניסה עם Google
          </button>
          {error && <p className="error" role="alert">{error}</p>}
        </div>
      )}
    </main>
  )
}

type Toast = { text: string; failed?: boolean; undo?: () => Promise<unknown> }

function Panel() {
  const route = useRoute()
  const orders = useCollection<Order>('orders')
  const sales = useCollection<Sale>('sales')
  const beers = useCollection<Beer>('beers')
  const [toast, setToast] = useState<Toast>()

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(undefined), toast.failed ? 12000 : 6000)
    return () => clearTimeout(timer)
  }, [toast])
  // A message from a list would cover the form's fields
  useEffect(() => { if (route.id) setToast(undefined) }, [route.id])

  const act: Act = useCallback(async (work, done, undo) => {
    try {
      await work()
      setToast({ text: done, undo })
      return true
    } catch (e) {
      setToast({ text: errorText(e), failed: true })
      return false
    }
  }, [])

  const tab = (route.tab in TABS ? route.tab : 'beers') as Tab
  const waiting = orders.items?.filter((o) => o.status === 'awaiting_payment').length ?? 0
  const isNew = route.id === 'new'
  const beer = beers.items?.find((b) => b.id === route.id)
  const sale = sales.items?.find((s) => s.id === route.id)

  let form
  if (tab === 'beers' && sales.items && (isNew || beer)) form = <BeerForm key={route.id} beer={beer} sales={sales.items} act={act} />
  if (tab === 'sale' && beers.items && (sale || (isNew && beers.items.length > 0))) {
    form = <SaleForm key={route.id} sale={sale} beers={beers.items} beerId={route.from} act={act} />
  }

  return (
    <div className="admin-page">
      <main>
        {form ?? (
          <>
            {tab === 'sale' && <SaleScreen sales={sales} orders={orders} beers={beers.items} act={act} />}
            {tab === 'beers' && <Beers beers={beers} />}
            {tab === 'settings' && <Settings act={act} />}
          </>
        )}
      </main>
      {!form && (
        <nav className="tab-bar" aria-label="ניהול">
          {(Object.keys(TABS) as Tab[]).map((key) => (
            <a key={key} href={`#${key}`} aria-current={tab === key ? 'page' : undefined}>
              <span className="tab-icon">
                <Icon name={key} />
                {key === 'sale' && waiting > 0 && <span className="badge" aria-label={`${waiting} ממתינות לתשלום`}>{waiting}</span>}
              </span>
              {TABS[key]}
            </a>
          ))}
        </nav>
      )}
      <div className="toast-area" role="status">
        {toast && (
          <div className={toast.failed ? 'toast failed' : 'toast'}>
            <span>{toast.text}</span>
            {toast.undo && <button onClick={() => act(toast.undo!, 'השינוי בוטל')}>ביטול</button>}
          </div>
        )}
      </div>
    </div>
  )
}
