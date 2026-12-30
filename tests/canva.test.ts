import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { CanvaError, designId, finishLogin, importLabel, startLogin, type CanvaEnv } from '../worker/canva.ts'
import type { Doc, Write } from '../worker/firestore.ts'

const ORIGIN = 'https://brewery.example'
const LINK = 'https://www.canva.com/design/DAHbKO-9adk/_I26fU05bI2Fjhaj7lt2IA/edit'
const failsWith = (code: string) => (e: unknown) => e instanceof CanvaError && e.code === code
const realFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = realFetch })

function setUp(account?: object) {
  const docs = new Map<string, Record<string, any>>(account ? [['settings/canva', account]] : [])
  const pictures = new Map<string, ArrayBuffer>()
  const db = {
    get: async (path: string) => (docs.has(path) ? ({ ...docs.get(path), id: path } as Doc) : null),
    commit: async (writes: Write[]) => { for (const { path, data } of writes) docs.set(path, data) },
  }
  const env: CanvaEnv = {
    CANVA_CLIENT_ID: 'id',
    CANVA_CLIENT_SECRET: 'secret',
    LABELS: { get: async () => null, put: async (key, value) => { pictures.set(key, value) } },
  }
  const calls: { url: string; body?: any }[] = []
  let polls = 0
  globalThis.fetch = async (input, init) => {
    const url = String(input)
    calls.push({ url, body: init?.body })
    if (url.endsWith('/oauth/token')) return Response.json({ access_token: 'new', refresh_token: 'next', expires_in: 14400 })
    if (url.endsWith('/exports')) return Response.json({ job: { id: 'job', status: 'in_progress' } })
    if (url.endsWith('/exports/job')) return Response.json({ job: polls++ ? { id: 'job', status: 'success', urls: ['https://export.example/a.jpg'] } : { id: 'job', status: 'in_progress' } })
    if (url === 'https://export.example/a.jpg') return new Response('picture')
    if (url === 'https://canva.link/abc') return new Response(null, { status: 302, headers: { location: LINK } })
    return new Response('unexpected', { status: 500 })
  }
  return { docs, pictures, db, env, calls }
}

test('design links are read, and other addresses refused', async () => {
  setUp()
  assert.equal(await designId(LINK), 'DAHbKO-9adk')
  assert.equal(await designId('https://canva.link/abc'), 'DAHbKO-9adk')
  for (const bad of ['', 'x', 'https://canva.com.evil.example/design/DA1', 'https://evilcanva.com/design/DA1', 'https://www.canva.com/']) {
    await assert.rejects(designId(bad), failsWith('canva_bad_link'))
  }
})

test('only a login the admin started is accepted, once', async () => {
  const { db, env, docs } = setUp()
  const state = new URL(await startLogin(env, db, ORIGIN)).searchParams.get('state')!
  const back = (s: string) => new URL(`${ORIGIN}/api/canva/callback?code=c&state=${s}`)
  await assert.rejects(finishLogin(env, db, back('wrong')), failsWith('canva_failed'))
  assert.equal(docs.has('settings/canva'), false)
  await finishLogin(env, db, back(state))
  assert.equal(docs.get('settings/canva')!.refreshToken, 'next')
  await assert.rejects(finishLogin(env, db, back(state)), failsWith('canva_failed'))
  await assert.rejects(finishLogin(env, db, back('')), failsWith('canva_failed'))
})

test('a design becomes a stored picture, with an expired token renewed', async () => {
  const { db, env, docs, pictures, calls } = setUp({ accessToken: 'old', refreshToken: 'first', expires: 0 })
  const url = await importLabel(env, db, LINK, ORIGIN, 0)
  const [[id, picture]] = [...pictures]
  assert.equal(url, `${ORIGIN}/api/labels/${id}`)
  assert.equal(new TextDecoder().decode(picture), 'picture')
  assert.equal(docs.get('settings/canva')!.refreshToken, 'next')
  const { design_id, format } = JSON.parse(calls.find((c) => c.url.endsWith('/exports'))!.body)
  assert.deepEqual([design_id, format.pages], ['DAHbKO-9adk', [1]])
})

test('without a connection the admin is told so', async () => {
  const { db, env } = setUp()
  await assert.rejects(importLabel(env, db, LINK, ORIGIN, 0), failsWith('canva_not_connected'))
  await assert.rejects(importLabel({ ...env, CANVA_CLIENT_ID: '' }, db, LINK, ORIGIN, 0), failsWith('canva_not_set_up'))
})
