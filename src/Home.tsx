import { useEffect, useState } from 'react'
import type { PublicSale } from '../shared/schema.ts'
import { fetchSales } from './api.ts'
import { Bottle } from './Bottle.tsx'
import { palette } from './palette.ts'

export function Home() {
  const [sales, setSales] = useState<PublicSale[]>()

  // The bottles are decoration: when they cannot load, the shop page explains why
  useEffect(() => {
    fetchSales().then(setSales, () => setSales([]))
  }, [])

  return (
    <main className="home">
      <div className="stage">
        {sales?.slice(0, 3).map((sale) => (
          <span key={sale.id} style={palette(sale)}>
            <Bottle name={sale.beerName} imageUrl={sale.labelImageUrl} />
          </span>
        ))}
        {sales?.length === 0 && <Bottle name="בקרוב" imageUrl="" />}
      </div>
      <div className="home-info">
        <h1 dir="ltr">Avrux Brewery</h1>
        <p>בירה ביתית בבישול קטן, למכירה לשכנים</p>
        <a className="button primary" href="/shop">להזמנת בירה</a>
        <a className="button" href="/admin">כניסת מנהל</a>
      </div>
    </main>
  )
}
