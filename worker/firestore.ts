// Minimal Firestore REST client: the official admin SDK does not run on Workers.

export type FirestoreEnv = { FIREBASE_SERVICE_ACCOUNT: string; FIRESTORE_EMULATOR_HOST?: string }
type ServiceAccount = { project_id: string; client_email: string; private_key: string }
type Value = Record<string, any>
type Fields = Record<string, Value>
export type Doc = Record<string, any> & { id: string }
export type Write = { path: string; data: Record<string, unknown>; mode: 'create' | 'update' | 'set' }

export class FirestoreError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function encode(value: unknown): Value {
  if (value === null || value === undefined) return { nullValue: null }
  if (typeof value === 'string') return { stringValue: value }
  if (typeof value === 'boolean') return { booleanValue: value }
  if (typeof value === 'number') return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value }
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encode) } }
  return { mapValue: { fields: encodeFields(value as Record<string, unknown>) } }
}

const encodeFields = (data: Record<string, unknown>): Fields =>
  Object.fromEntries(Object.entries(data).map(([k, v]) => [k, encode(v)]))

export function decode(value: Value): unknown {
  if ('integerValue' in value) return Number(value.integerValue)
  if ('arrayValue' in value) return (value.arrayValue.values ?? []).map(decode)
  if ('mapValue' in value) return decodeFields(value.mapValue.fields)
  if ('nullValue' in value) return null
  return Object.values(value)[0]
}

const decodeFields = (fields: Fields = {}) =>
  Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, decode(v)]))

const toDoc = (raw: { name: string; fields?: Fields }): Doc => ({
  ...decodeFields(raw.fields),
  id: raw.name.split('/').pop()!,
})

let cachedToken: { value: string; email: string; expires: number } | undefined

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')

async function accessToken(account: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  if (cachedToken?.email === account.client_email && cachedToken.expires > now + 60) return cachedToken.value

  const part = (value: object) => base64url(new TextEncoder().encode(JSON.stringify(value)))
  const audience = 'https://oauth2.googleapis.com/token'
  const unsigned = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: audience,
    iat: now,
    exp: now + 3600,
  })}`
  const der = Uint8Array.from(atob(account.private_key.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0))
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned))

  const response = await fetch(audience, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${base64url(new Uint8Array(signature))}`,
    }),
  })
  if (!response.ok) throw new FirestoreError(response.status, `Google sign-in failed: ${await response.text()}`)
  const body = (await response.json()) as { access_token: string; expires_in: number }
  cachedToken = { value: body.access_token, email: account.client_email, expires: now + body.expires_in }
  return body.access_token
}

export class Firestore {
  #account: ServiceAccount
  #emulator?: string
  #root: string

  constructor(env: FirestoreEnv) {
    this.#account = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT)
    this.#emulator = env.FIRESTORE_EMULATOR_HOST
    this.#root = `projects/${this.#account.project_id}/databases/(default)/documents`
  }

  async #call(suffix: string, body: unknown): Promise<any> {
    const origin = this.#emulator ? `http://${this.#emulator}` : 'https://firestore.googleapis.com'
    const token = this.#emulator ? 'owner' : await accessToken(this.#account)
    const response = await fetch(`${origin}/v1/${this.#root}${suffix}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!response.ok) throw new FirestoreError(response.status, await response.text())
    return response.json()
  }

  /** Whether firestore.rules let this signed-in browser read the settings, which only the admin can. */
  async isAdmin(authorization: string | null): Promise<boolean> {
    if (!authorization) return false
    const origin = this.#emulator ? `http://${this.#emulator}` : 'https://firestore.googleapis.com'
    const response = await fetch(`${origin}/v1/${this.#root}/settings/payment`, { headers: { authorization } })
    return response.ok || response.status === 404
  }

  async get(path: string, transaction?: string): Promise<Doc | null> {
    // batchGet rather than GET: the emulator hangs on GET with a transaction parameter
    const [row] = await this.#call(':batchGet', { documents: [`${this.#root}/${path}`], transaction })
    return row.found ? toDoc(row.found) : null
  }

  /** All documents in a collection, optionally where one field equals a value. Newest first. */
  async list(collection: string, where?: [field: string, value: unknown]): Promise<Doc[]> {
    const rows = await this.#call(':runQuery', {
      structuredQuery: {
        from: [{ collectionId: collection }],
        where: where && { fieldFilter: { field: { fieldPath: where[0] }, op: 'EQUAL', value: encode(where[1]) } },
      },
    })
    return (rows as any[])
      .filter((row) => row.document)
      .map((row) => toDoc(row.document))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  }

  async commit(writes: Write[], transaction?: string): Promise<void> {
    await this.#call(':commit', {
      transaction,
      writes: writes.map(({ path, data, mode }) => ({
        update: { name: `${this.#root}/${path}`, fields: encodeFields(data) },
        updateMask: mode === 'update' ? { fieldPaths: Object.keys(data) } : undefined,
        currentDocument: mode === 'set' ? undefined : { exists: mode === 'update' },
      })),
    })
  }

  /** Reads through `get`, then commits the returned writes atomically. Retries on contention. */
  async transaction<T>(
    run: (get: (path: string) => Promise<Doc | null>) => Promise<{ result: T; writes: Write[] }>,
  ): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      const { transaction } = await this.#call(':beginTransaction', {})
      try {
        const { result, writes } = await run((path) => this.get(path, transaction))
        await this.commit(writes, transaction)
        return result
      } catch (error) {
        const contended = error instanceof FirestoreError && error.status === 409
        if (!contended || attempt >= 5) {
          await this.#call(':rollback', { transaction }).catch(() => {})
          throw error
        }
        await new Promise((resolve) => setTimeout(resolve, 50 * 2 ** attempt * (1 + Math.random())))
      }
    }
  }
}
