import '@fontsource-variable/assistant'
import '@fontsource/suez-one/hebrew.css'
import '@fontsource/suez-one/latin.css'
import './styles.css'
import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { OrderPage } from './OrderPage.tsx'
import { Shop } from './Shop.tsx'

// Loaded only at /admin, so customers never download Firebase.
const Admin = lazy(() => import('./admin/Admin.tsx'))

function App() {
  const [, page, id] = location.pathname.split('/')
  if (page === 'admin') return <Admin />
  if (page === 'order' && id) return <OrderPage id={id} />
  return <Shop />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={<p className="message">טוען…</p>}>
      <App />
    </Suspense>
  </StrictMode>,
)
