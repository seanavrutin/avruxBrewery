import type { SaleFields } from './schema.ts'

type Prices = Pick<SaleFields, 'priceIls'> & { bundle?: SaleFields['bundle'] }

const round = (amount: number) => Math.round(amount * 100) / 100

/** What a number of bottles costs: every full bundle at its special price, the rest one by one. */
export function priceOf({ priceIls, bundle }: Prices, quantity: number) {
  const bundles = bundle ? Math.floor(quantity / bundle.bottles) : 0
  return round(bundles * (bundle?.priceIls ?? 0) + (quantity - bundles * (bundle?.bottles ?? 0)) * priceIls)
}

/** How much less that is than buying each bottle on its own. */
export const savingOf = (sale: Prices, quantity: number) => round(sale.priceIls * quantity - priceOf(sale, quantity))

/** Why a bundle makes no sense for its sale, or null when it does. */
export function bundleProblem(sale: Prices & Pick<SaleFields, 'maxPerOrder'>): 'not_cheaper' | 'over_max' | null {
  if (!sale.bundle) return null
  if (sale.bundle.bottles > sale.maxPerOrder) return 'over_max'
  return savingOf(sale, sale.bundle.bottles) > 0 ? null : 'not_cheaper'
}
