import { doc, getDoc, setDoc } from 'firebase/firestore'
import { useEffect, useState, type FormEvent } from 'react'
import type { Settings } from '../../shared/schema.ts'
import { db, errorText } from './firebase.ts'

const ref = doc(db, 'settings', 'payment')

export function PaymentSettings() {
  const [settings, setSettings] = useState<Settings>()
  const [message, setMessage] = useState('')

  useEffect(() => {
    getDoc(ref).then(
      (snapshot) => setSettings({ bitPhone: '', payboxUrl: '', ...snapshot.data() }),
      (e) => setMessage(errorText(e)),
    )
  }, [])

  function submit(event: FormEvent) {
    event.preventDefault()
    setDoc(ref, settings!).then(() => setMessage('נשמר'), (e) => setMessage(errorText(e)))
  }

  return (
    <form className="admin" onSubmit={submit}>
      <h1>פרטי תשלום</h1>
      <p>הלקוחות רואים את הפרטים האלה רק אחרי שהזמינו.</p>
      {settings && (
        <>
          <div className="fields">
            <label>
              מספר טלפון לביט
              <input type="tel" dir="ltr" value={settings.bitPhone} onChange={(e) => setSettings({ ...settings, bitPhone: e.target.value })} />
            </label>
            <label>
              קישור לפייבוקס
              <input type="url" dir="ltr" pattern="https://.+" placeholder="https://" value={settings.payboxUrl} onChange={(e) => setSettings({ ...settings, payboxUrl: e.target.value })} />
            </label>
          </div>
          <div className="bar"><button className="primary">שמירה</button></div>
        </>
      )}
      {message && <p role="status">{message}</p>}
    </form>
  )
}
