import { signOut } from 'firebase/auth'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { useEffect, useState, type FormEvent } from 'react'
import type { Settings as Payment } from '../../shared/schema.ts'
import { auth, canva, db, errorText } from './firebase.ts'
import { Icon, type Act } from './parts.tsx'

const ref = doc(db, 'settings', 'payment')

export function Settings({ act }: { act: Act }) {
  const [payment, setPayment] = useState<Payment>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [changed, setChanged] = useState(false)
  const [connected, setConnected] = useState<boolean>()
  const [canvaError, setCanvaError] = useState(new URLSearchParams(location.search).has('canva') ? 'החיבור ל־Canva לא הושלם. נסו שוב.' : '')
  const change = (changes: Partial<Payment>) => {
    setChanged(true)
    setPayment((p) => p && { ...p, ...changes })
  }

  useEffect(() => {
    getDoc(ref).then(
      (snapshot) => setPayment({ bitPhone: '', payboxUrl: '', ...snapshot.data() }),
      (e) => setError(errorText(e)),
    )
    getDoc(doc(db, 'settings', 'canva')).then((snapshot) => setConnected(snapshot.exists()), () => setConnected(false))
  }, [])

  const connect = () => canva('login').then((url) => location.assign(url), (e) => setCanvaError(e.message))

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    if (await act(() => setDoc(ref, payment!), 'פרטי התשלום נשמרו')) setChanged(false)
    setBusy(false)
  }

  return (
    <>
      <h1>הגדרות</h1>
      {error && <p className="error" role="alert">{error}</p>}
      {payment && (
        <form onSubmit={submit}>
          <h2>תשלום</h2>
          <div className="group">
            <label>
              טלפון לביט
              <input type="tel" dir="ltr" placeholder="050…" value={payment.bitPhone} onChange={(e) => change({ bitPhone: e.target.value })} />
            </label>
            <label>
              פייבוקס
              <input type="url" dir="ltr" pattern="https://.+" placeholder="https://" value={payment.payboxUrl} onChange={(e) => change({ payboxUrl: e.target.value })} />
            </label>
          </div>
          <p className="hint">הלקוחות רואים את הפרטים האלה רק אחרי שהזמינו.</p>
          {changed && <button className="primary" disabled={busy}>שמירה</button>}
        </form>
      )}
      <h2>Canva</h2>
      <div className="group">
        <button className="row accent" disabled={connected === undefined} onClick={connect}>{connected ? 'חיבור מחדש ל־Canva' : 'חיבור ל־Canva'} <Icon name={connected ? 'done' : 'open'} /></button>
      </div>
      {canvaError ? <p className="error" role="alert">{canvaError}</p> : <p className="hint">כשיש חיבור, קישור לעיצוב שמדביקים בבירה הופך לתווית שעל הבקבוק.</p>}
      <h2>האתר</h2>
      <div className="group">
        <a className="row" href="/shop">דף ההזמנה <Icon name="open" /></a>
        <a className="row" href="/">העמוד הראשי <Icon name="open" /></a>
      </div>
      <div className="group">
        <button className="row danger" onClick={() => signOut(auth)}>יציאה מהחשבון</button>
      </div>
    </>
  )
}
