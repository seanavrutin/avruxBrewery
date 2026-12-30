// Turns a Canva design link into a label picture on our own address, since Canva's export links expire.
// API: https://www.canva.dev/docs/connect/
import type { Firestore } from './firestore.ts'

export type CanvaEnv = {
  CANVA_CLIENT_ID?: string
  CANVA_CLIENT_SECRET?: string
  LABELS: {
    get(key: string, type: 'stream'): Promise<ReadableStream | null>
    put(key: string, value: ArrayBuffer): Promise<void>
  }
}
type Db = Pick<Firestore, 'get' | 'commit'>
type Tokens = { access_token: string; refresh_token: string; expires_in: number }

const API = 'https://api.canva.com/rest/v1'
const LOGIN = 'settings/canvaLogin'
const ACCOUNT = 'settings/canva'
const LOGIN_MINUTES = 10

/** An expected failure; `code` is translated to Hebrew by the admin. */
export class CanvaError extends Error {
  code: 'canva_not_set_up' | 'canva_not_connected' | 'canva_bad_link' | 'canva_no_access' | 'canva_failed'
  constructor(code: CanvaError['code'], detail = '') {
    super(`${code} ${detail}`)
    this.code = code
  }
}

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
const secret = () => base64url(crypto.getRandomValues(new Uint8Array(48)))
const callback = (origin: string) => `${origin}/api/canva/callback`

function credentials(env: CanvaEnv) {
  if (!env.CANVA_CLIENT_ID || !env.CANVA_CLIENT_SECRET) throw new CanvaError('canva_not_set_up')
  return { id: env.CANVA_CLIENT_ID, secret: env.CANVA_CLIENT_SECRET }
}

/** The Canva page where Sean allows the site to read designs. */
export async function startLogin(env: CanvaEnv, db: Db, origin: string): Promise<string> {
  const { id } = credentials(env)
  const [state, verifier] = [secret(), secret()]
  await db.commit([{ path: LOGIN, data: { state, verifier, expires: Date.now() + LOGIN_MINUTES * 60_000 }, mode: 'set' }])
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return `https://www.canva.com/api/oauth/authorize?${new URLSearchParams({
    response_type: 'code',
    client_id: id,
    scope: 'design:content:read',
    redirect_uri: callback(origin),
    state,
    code_challenge: base64url(new Uint8Array(hash)),
    code_challenge_method: 'S256',
  })}`
}

/** Canva sends the browser back here. Only a login the admin started knows the state. */
export async function finishLogin(env: CanvaEnv, db: Db, url: URL): Promise<void> {
  const login = await db.get(LOGIN)
  const code = url.searchParams.get('code')
  if (!code || !login?.state || login.state !== url.searchParams.get('state') || login.expires < Date.now()) {
    throw new CanvaError('canva_failed', 'login refused or expired')
  }
  await db.commit([{ path: LOGIN, data: {}, mode: 'set' }])
  await requestTokens(env, db, { grant_type: 'authorization_code', code, code_verifier: login.verifier, redirect_uri: callback(url.origin) })
}

async function requestTokens(env: CanvaEnv, db: Db, body: Record<string, string>): Promise<string> {
  const { id, secret } = credentials(env)
  const response = await fetch(`${API}/oauth/token`, {
    method: 'POST',
    headers: { authorization: `Basic ${btoa(`${id}:${secret}`)}` },
    body: new URLSearchParams(body),
  })
  if (response.status === 400 || response.status === 401) throw new CanvaError('canva_not_connected', await response.text())
  if (!response.ok) throw new CanvaError('canva_failed', await response.text())
  const tokens = (await response.json()) as Tokens
  // Each refresh token works once, so the new one must replace it
  await db.commit([{
    path: ACCOUNT,
    data: { accessToken: tokens.access_token, refreshToken: tokens.refresh_token, expires: Date.now() + tokens.expires_in * 1000 },
    mode: 'set',
  }])
  return tokens.access_token
}

async function accessToken(env: CanvaEnv, db: Db): Promise<string> {
  credentials(env)
  const account = await db.get(ACCOUNT)
  if (!account?.refreshToken) throw new CanvaError('canva_not_connected')
  if (account.expires > Date.now() + 120_000) return account.accessToken
  return requestTokens(env, db, { grant_type: 'refresh_token', refresh_token: account.refreshToken })
}

/** Reads the design id from a full link, or from the short canva.link the phone app shares. */
export async function designId(link: string): Promise<string> {
  let url = URL.parse(link)
  if (url?.protocol === 'https:' && url.hostname === 'canva.link') {
    const response = await fetch(url, { redirect: 'manual' })
    url = URL.parse(response.headers.get('location') ?? '')
  }
  const id = url && /(^|\.)canva\.com$/.test(url.hostname) && url.pathname.match(/^\/design\/([\w-]+)/)?.[1]
  if (!id) throw new CanvaError('canva_bad_link')
  return id
}

/** Copies the design's first page into our storage and returns its address there. */
export async function importLabel(env: CanvaEnv, db: Db, link: string, origin: string, wait = 1000): Promise<string> {
  const design_id = await designId(link)
  const token = await accessToken(env, db)
  const call = async (path: string, body?: object) => {
    const response = await fetch(`${API}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
    })
    if (response.status === 401) throw new CanvaError('canva_not_connected')
    if (response.status === 403 || response.status === 404) throw new CanvaError('canva_no_access', await response.text())
    if (!response.ok) throw new CanvaError('canva_failed', await response.text())
    return ((await response.json()) as { job: { id: string; status: string; urls?: string[]; error?: unknown } }).job
  }

  let job = await call('/exports', { design_id, format: { type: 'jpg', quality: 85, width: 2400, pages: [1] } })
  for (let i = 0; job.status === 'in_progress' && i < 30; i++) {
    await new Promise((resolve) => setTimeout(resolve, wait))
    job = await call(`/exports/${job.id}`)
  }
  if (job.status !== 'success' || !job.urls?.[0]) throw new CanvaError('canva_failed', JSON.stringify(job.error ?? job.status))

  const picture = await fetch(job.urls[0])
  if (!picture.ok) throw new CanvaError('canva_failed', `download ${picture.status}`)
  // A new address each time, because browsers keep the old picture
  const id = crypto.randomUUID()
  await env.LABELS.put(id, await picture.arrayBuffer())
  return `${origin}/api/labels/${id}`
}

export async function labelPicture(env: CanvaEnv, id: string): Promise<Response | null> {
  const picture = await env.LABELS.get(id, 'stream')
  return picture && new Response(picture, {
    headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' },
  })
}
