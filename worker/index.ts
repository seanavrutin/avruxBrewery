import { orderRequest } from '../shared/schema.ts'
import { CanvaError, finishLogin, importLabel, labelPicture, startLogin, type CanvaEnv } from './canva.ts'
import { Firestore, type FirestoreEnv } from './firestore.ts'
import { handleMcp } from './mcp.ts'
import { getPublicOrder, listOpenSales, OrderError, placeOrder } from './orders.ts'

type Env = FirestoreEnv & CanvaEnv & {
  MCP_TOKEN?: string
  ORDER_LIMIT: { limit(options: { key: string }): Promise<{ success: boolean }> }
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

async function sameSecret(a: string, b: string): Promise<boolean> {
  const hash = async (text: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  const [x, y] = await Promise.all([hash(a), hash(b)])
  return x.reduce((diff, byte, i) => diff | (byte ^ y[i]), 0) === 0
}

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
  const { pathname, origin } = url
  const [, area, name, id] = pathname.split('/')

  // The token sits in the path because claude.ai connectors take a URL, not a custom header.
  if (area === 'mcp') {
    const configured = env.MCP_TOKEN && env.MCP_TOKEN.length >= 32
    if (!configured || !(await sameSecret(name ?? '', env.MCP_TOKEN!))) return json({ error: 'not_found' }, 404)
    // GET would open an event stream, which a stateless server never writes to
    if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
    return handleMcp(request, new Firestore(env))
  }

  if (request.method === 'GET' && name === 'sales' && !id) return json(await listOpenSales(new Firestore(env)))

  if (request.method === 'GET' && name === 'orders' && UUID.test(id ?? '')) {
    const order = await getPublicOrder(new Firestore(env), id)
    return order ? json(order) : json({ error: 'not_found' }, 404)
  }

  if (request.method === 'POST' && name === 'orders' && !id) {
    const { success } = await env.ORDER_LIMIT.limit({ key: request.headers.get('cf-connecting-ip') ?? 'local' })
    if (!success) return json({ error: 'rate_limited' }, 429)
    const parsed = orderRequest.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return json({ error: 'invalid', fields: parsed.error.issues.map((i) => i.path[0]) }, 400)
    return json({ id: await placeOrder(new Firestore(env), parsed.data) }, 201)
  }

  if (request.method === 'GET' && name === 'labels' && UUID.test(id ?? '')) {
    const picture = await labelPicture(env, id)
    if (picture) return picture
  }

  if (request.method === 'GET' && name === 'canva' && id === 'callback') {
    let result = ''
    await finishLogin(env, new Firestore(env), url).catch((error) => {
      console.error(error)
      result = '?canva=failed'
    })
    return new Response(null, { status: 302, headers: { location: `/admin${result}#settings` } })
  }

  if (request.method === 'POST' && name === 'canva') {
    const db = new Firestore(env)
    if (!(await db.isAdmin(request.headers.get('authorization')))) return json({ error: 'not_admin' }, 403)
    if (id === 'login') return json({ url: await startLogin(env, db, origin) })
    if (id === 'label') {
      const body = (await request.json().catch(() => null)) as { url?: unknown } | null
      return json({ url: await importLabel(env, db, String(body?.url), origin) })
    }
  }

  return json({ error: 'not_found' }, 404)
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      return await route(request, env)
    } catch (error) {
      if (error instanceof OrderError) return json({ error: error.code }, 409)
      console.error(error)
      if (error instanceof CanvaError) return json({ error: error.code }, 409)
      return json({ error: 'server_error' }, 500)
    }
  },
}
