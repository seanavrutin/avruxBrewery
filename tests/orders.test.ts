// Needs the Firestore emulator; `npm test` starts it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { priceOf, savingOf } from '../shared/price.ts'
import { orderRequest, type Beer, type Sale } from '../shared/schema.ts'
import { decode, encode, Firestore } from '../worker/firestore.ts'
import { getPublicOrder, listOpenSales, OrderError, placeOrder, setOrderStatus } from '../worker/orders.ts'
import { tools } from '../worker/tools.ts'

const db = new Firestore({
  FIREBASE_SERVICE_ACCOUNT: JSON.stringify({ project_id: 'demo-avrux' }),
  FIRESTORE_EMULATOR_HOST: process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080',
})
const run = (name: string, input: object) => tools.find((t) => t.name === name)!.run(db, input) as Promise<any>

async function openSale(stock: number): Promise<Sale> {
  const beer: Beer = await run('create_beer', { name: 'בירת בדיקה', abv: 5.2, notes: 'secret recipe', pageColour: '#cfdcc3', flavours: ['בננה'] })
  const sale: Sale = await run('create_sale', { beerId: beer.id, priceIls: 19.9, bottleMl: 330, stock, maxPerOrder: 6, pickupInfo: 'רחוב סודי 1' })
  return run('update_sale', { id: sale.id, changes: { status: 'open' } })
}
const request = (saleId: string, quantity: number) =>
  orderRequest.parse({ requestId: crypto.randomUUID(), saleId, quantity, name: 'דנה', phone: '+972 50-123-4567', note: '', isAdult: true })
const refusedWith = (code: string) => (e: unknown) => e instanceof OrderError && e.code === code
const sold = async (id: string) => (await db.get(`sales/${id}`))!.sold

test('values survive the Firestore encoding', () => {
  const value = { s: 'א', n: 1, d: 1.052, z: null, b: false, a: [{ x: [] }], m: {} }
  assert.deepEqual(decode(encode(value)), value)
})

test('phone numbers are normalised and bad ones refused', () => {
  assert.equal(request('x', 1).phone, '0501234567')
  assert.throws(() => orderRequest.parse({ ...request('x', 1), phone: '123' }))
})

test('full bundles get the special price and the rest the normal one', () => {
  const sale = { priceIls: 22, bundle: { bottles: 4, priceIls: 75 } }
  assert.deepEqual([1, 3, 4, 5, 8, 9].map((n) => priceOf(sale, n)), [22, 66, 75, 97, 150, 172])
  assert.equal(savingOf(sale, 8), 26)
  assert.equal(priceOf({ priceIls: 19.9 }, 3), 59.7)
})

test('orders are charged the bundle price, and pointless bundles are refused', async () => {
  const sale = await openSale(10)
  await run('update_sale', { id: sale.id, changes: { bundle: { bottles: 4, priceIls: 70 } } })
  const id = await placeOrder(db, request(sale.id, 5))
  assert.equal((await getPublicOrder(db, id))!.totalIls, 89.9)
  await assert.rejects(run('update_sale', { id: sale.id, changes: { bundle: { bottles: 4, priceIls: 80 } } }), /no less/)
  await assert.rejects(run('update_sale', { id: sale.id, changes: { maxPerOrder: 3 } }), /maxPerOrder/)
})

test('the server prices the order and hides private data', async () => {
  const sale = await openSale(10)
  const id = await placeOrder(db, request(sale.id, 3))
  const order = (await getPublicOrder(db, id))!
  assert.equal(order.totalIls, 59.7)
  assert.equal('phone' in order || 'name' in order, false)
  assert.equal(order.pageColour, '#cfdcc3')
  const sales = await listOpenSales(db)
  assert.deepEqual(sales.find((s) => s.id === sale.id)!.flavours, ['בננה'])
  const listed = JSON.stringify(sales)
  assert.ok(listed.includes(sale.id))
  assert.ok(!listed.includes('secret recipe') && !listed.includes('רחוב סודי'))
})

test('repeating a request does not order twice', async () => {
  const sale = await openSale(10)
  const same = request(sale.id, 2)
  assert.equal(await placeOrder(db, same), await placeOrder(db, same))
  assert.equal(await sold(sale.id), 2)
})

test('simultaneous orders cannot oversell', async () => {
  const sale = await openSale(5)
  const results = await Promise.allSettled(Array.from({ length: 4 }, () => placeOrder(db, request(sale.id, 2))))
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 2)
  assert.equal(await sold(sale.id), 4)
})

test('closed sales and oversized orders are refused', async () => {
  const sale = await openSale(20)
  await assert.rejects(placeOrder(db, request(sale.id, 7)), refusedWith('too_many'))
  await run('update_sale', { id: sale.id, changes: { status: 'closed' } })
  await assert.rejects(placeOrder(db, request(sale.id, 1)), refusedWith('sale_closed'))
})

test('cancelling returns bottles once; restoring needs stock', async () => {
  const sale = await openSale(4)
  const first = await placeOrder(db, request(sale.id, 4))
  await setOrderStatus(db, first, 'cancelled')
  await setOrderStatus(db, first, 'cancelled')
  assert.equal(await sold(sale.id), 0)
  await placeOrder(db, request(sale.id, 1))
  await assert.rejects(setOrderStatus(db, first, 'paid'), /Not enough/)
})

test('updating a beer keeps the other fields', async () => {
  const beer = await run('create_beer', { name: 'A', notes: 'keep' })
  assert.equal((await run('update_beer', { id: beer.id, changes: { abv: 6 } })).notes, 'keep')
  await assert.rejects(run('update_beer', { id: 'missing', changes: {} }), /Not found/)
})
