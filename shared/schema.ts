import { z } from 'zod'

const httpsUrl = z.string().regex(/^https:\/\/\S+$/, 'must be an https:// URL')
const optionalUrl = z.union([z.literal(''), httpsUrl])
const optionalDate = z.union([z.literal(''), z.iso.date()])

export const SALE_STATUSES = ['draft', 'open', 'closed'] as const
export const ORDER_STATUSES = ['awaiting_payment', 'paid', 'delivered', 'cancelled'] as const

const colour = z.string().regex(/^#[0-9a-f]{6}$/i, 'must be a colour such as #f2cbb3')
const score = z.number().int().min(0).max(10).nullable()

/** How a beer looks and tastes on the shop page. Kept on the beer and copied to its sales. */
const lookFields = {
  pageColour: colour.describe('Page background; soft and light works best'),
  labelColour: colour.describe('Label art; the text colour is a dark shade of it'),
  bitterness: score.describe('0-10 for the taste scale; null hides it'),
  body: score.describe('0-10 for the taste scale; null hides it'),
  sweetness: score.describe('0-10 for the taste scale; null hides it'),
  flavours: z.array(z.string().trim().min(1).max(30)).max(6).describe('Short Hebrew flavour words, e.g. "מנגו"'),
}

/** Private brew log. Never exposed through the public API. */
export const beerFields = z.object({
  name: z.string().trim().min(1).max(100),
  style: z.string().max(100).describe('e.g. "West Coast IPA"'),
  description: z.string().max(2000).describe('Hebrew marketing text; copied to the public sale page'),
  batchLiters: z.number().min(0).nullable(),
  abv: z.number().min(0).max(30).nullable().describe('Percent alcohol'),
  ibu: z.number().min(0).nullable(),
  og: z.number().min(0.9).max(1.3).nullable().describe('Original gravity, e.g. 1.052'),
  fg: z.number().min(0.9).max(1.3).nullable().describe('Final gravity, e.g. 1.011'),
  brewDate: optionalDate.describe('YYYY-MM-DD or empty'),
  bottlingDate: optionalDate.describe('YYYY-MM-DD or empty'),
  ingredients: z
    .array(z.object({ name: z.string(), amount: z.string(), timing: z.string().describe('e.g. "60 min", "dry hop day 5"') }))
    .max(100),
  steps: z.array(z.string()).max(100).describe('Brewing steps in order'),
  notes: z.string().max(20000).describe('Private notes: tasting, what to change next time'),
  canvaUrl: optionalUrl.describe('Canva label design link'),
  labelImageUrl: optionalUrl.describe('Direct https link to an exported label image; shown on the sale page'),
  links: z.array(z.object({ label: z.string(), url: httpsUrl })).max(30),
  ...lookFields,
})

/** A public offer. Beer details are copied in so the brew log itself stays private. */
export const saleFields = z.object({
  beerId: z.string().min(1).max(100).regex(/^[\w-]+$/),
  beerName: z.string().trim().min(1).max(100),
  style: z.string().max(100),
  abv: z.number().min(0).max(30).nullable(),
  description: z.string().max(2000),
  labelImageUrl: optionalUrl,
  priceIls: z.number().positive().max(10000).describe('Price per bottle in ILS'),
  bundle: z
    .object({ bottles: z.number().int().min(2).max(1000), priceIls: z.number().positive().max(100000) })
    .nullable()
    .describe('Special price for several bottles together, e.g. 4 for 75 ILS in total; null for none. Bottles beyond full bundles cost priceIls each'),
  bottleMl: z.number().int().positive().max(20000),
  stock: z.number().int().min(0).max(10000).describe('Total bottles offered, including ones already ordered'),
  maxPerOrder: z.number().int().min(1).max(1000),
  pickupInfo: z.string().max(500).describe('Where and when to collect, in Hebrew. Shown to customers only after they order'),
  status: z.enum(SALE_STATUSES),
  ...lookFields,
})

/** What a customer submits. The price is deliberately absent: the server sets it. */
export const orderRequest = z.object({
  requestId: z.uuid(),
  saleId: z.string().min(1).max(100).regex(/^[\w-]+$/),
  quantity: z.number().int().min(1).max(1000),
  name: z.string().trim().min(2).max(80),
  phone: z
    .string()
    .max(30)
    .transform((p) => p.replace(/[\s-]/g, '').replace(/^\+972/, '0'))
    .pipe(z.string().regex(/^0\d{8,9}$/)),
  note: z.string().trim().max(300),
  isAdult: z.literal(true),
})

export type BeerFields = z.infer<typeof beerFields>
export type SaleFields = z.infer<typeof saleFields>
export type Look = Pick<BeerFields, keyof typeof lookFields>
export type Colours = Pick<Look, 'pageColour' | 'labelColour'>
export type OrderRequest = z.infer<typeof orderRequest>
export type OrderStatus = (typeof ORDER_STATUSES)[number]

export type Beer = BeerFields & { id: string; createdAt: string; updatedAt: string }
export type Sale = SaleFields & { id: string; sold: number; createdAt: string; updatedAt: string }
export type Order = {
  id: string
  code: string
  saleId: string
  beerName: string
  quantity: number
  totalIls: number
  name: string
  phone: string
  note: string
  status: OrderStatus
  createdAt: string
  updatedAt: string
}
export type Settings = { bitPhone: string; payboxUrl: string }

export type PublicSale = Omit<SaleFields, 'beerId' | 'stock' | 'status' | 'pickupInfo'> & { id: string; available: number }
export type PublicOrder = Pick<Order, 'id' | 'code' | 'beerName' | 'quantity' | 'totalIls' | 'status'> & {
  pickupInfo: string
  payment: Settings
} & Colours

/** The look of a beer or sale, with defaults for documents saved before these fields existed. */
export const lookOf = (source: Partial<Look>): Look => ({
  pageColour: source.pageColour ?? '#f2cbb3',
  labelColour: source.labelColour ?? '#bd737b',
  bitterness: source.bitterness ?? null,
  body: source.body ?? null,
  sweetness: source.sweetness ?? null,
  flavours: source.flavours ?? [],
})
