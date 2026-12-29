import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import { collection, connectFirestoreEmulator, doc, getFirestore, onSnapshot, runTransaction, setDoc } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import type { Order, OrderStatus, Sale } from '../../shared/schema.ts'
import { soldAfterStatusChange } from '../../shared/stock.ts'

const app = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
})
export const auth = getAuth(app)
export const db = getFirestore(app)

if (import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
}

export function useCollection<T extends { createdAt: string }>(name: string) {
  const [items, setItems] = useState<T[]>()
  const [error, setError] = useState('')
  useEffect(
    () =>
      onSnapshot(
        collection(db, name),
        (snapshot) =>
          setItems(
            snapshot.docs
              .map((d) => ({ ...d.data(), id: d.id }) as unknown as T)
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
          ),
        (e) => setError(errorText(e)),
      ),
    [name],
  )
  return { items, error }
}

export function errorText(error: unknown): string {
  const { code, message } = error as { code?: string; message: string }
  return code === 'permission-denied' ? 'לחשבון הזה אין הרשאת ניהול.' : `הפעולה נכשלה: ${message}`
}

/** Creates the document when there is no id; otherwise changes only the given fields. */
export async function save(collectionName: string, id: string | undefined, data: object) {
  const now = new Date().toISOString()
  const ref = doc(db, collectionName, id ?? crypto.randomUUID())
  await setDoc(ref, { ...data, updatedAt: now, ...(id ? {} : { createdAt: now }) }, { mergeFields: [...Object.keys(data), 'updatedAt', ...(id ? [] : ['createdAt'])] })
}

export const changeOrderStatus = (orderId: string, status: OrderStatus) =>
  runTransaction(db, async (transaction) => {
    const orderRef = doc(db, 'orders', orderId)
    const order = (await transaction.get(orderRef)).data() as Order
    const saleRef = doc(db, 'sales', order.saleId)
    const sale = (await transaction.get(saleRef)).data() as Sale | undefined
    if (sale) transaction.update(saleRef, { sold: soldAfterStatusChange(sale, order, status) })
    transaction.update(orderRef, { status, updatedAt: new Date().toISOString() })
  })
