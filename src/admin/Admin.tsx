import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth'
import { useEffect, useState } from 'react'
import { Beers } from './Beers.tsx'
import { auth, errorText } from './firebase.ts'
import { Orders } from './Orders.tsx'
import { PaymentSettings } from './PaymentSettings.tsx'
import { Sales } from './Sales.tsx'

const TABS = { beers: 'בירות', sales: 'מכירות', orders: 'הזמנות', payment: 'תשלום' }
type Tab = keyof typeof TABS

export default function Admin() {
  const [user, setUser] = useState<User | null>()
  const [tab, setTab] = useState<Tab>('beers')
  const [error, setError] = useState('')

  useEffect(() => onAuthStateChanged(auth, setUser), [])

  return (
    <>
      <header className="site-header">
        <a href="/" className="brand" dir="ltr">Avrux Brewery</a>
        {user && (
          <>
            <nav>
              {(Object.keys(TABS) as Tab[]).map((key) => (
                <button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)}>
                  {TABS[key]}
                </button>
              ))}
            </nav>
            <button onClick={() => signOut(auth)}>יציאה</button>
          </>
        )}
      </header>
      <main className="admin">
        {user === undefined && <p className="message">טוען…</p>}
        {user === null && (
          <div className="empty">
            <h1>ניהול המבשלה</h1>
            <button className="primary" onClick={() => signInWithPopup(auth, new GoogleAuthProvider()).catch((e) => setError(errorText(e)))}>
              כניסה עם Google
            </button>
            {error && <p className="error" role="alert">{error}</p>}
          </div>
        )}
        {user && tab === 'beers' && <Beers />}
        {user && tab === 'sales' && <Sales />}
        {user && tab === 'orders' && <Orders />}
        {user && tab === 'payment' && <PaymentSettings />}
      </main>
    </>
  )
}
