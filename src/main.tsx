import '@fontsource-variable/rubik'
import '@fontsource/karantina/hebrew-700.css'
import '@fontsource/karantina/latin-700.css'
import './styles.css'
import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { Home } from './Home.tsx'
import { OrderPage } from './OrderPage.tsx'
import { Shop } from './Shop.tsx'

// Loaded only at /admin, so customers never download Firebase.
const Admin = lazy(() => import('./admin/Admin.tsx'))

function App() {
  const [, page, id] = location.pathname.split('/')
  if (page === 'admin') return <Admin />
  if (page === 'order' && id) return <OrderPage id={id} />
  if (page === 'shop') return <Shop />
  return <Home />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={<p className="message">טוען…</p>}>
      <App />
    </Suspense>
  </StrictMode>,
)
