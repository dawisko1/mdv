/**
 * These exercise a real HTTP server, so they run in the Node environment:
 * jsdom provides no `fetch`, and there is no DOM involved.
 *
 * @jest-environment node
 */
import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import {
  AccountRepository,
  DocumentRepository,
  MemoryDriver,
  Migrator,
  migrations,
} from '@xmled/database'
import {
  Logger,
  MemoryLogDriver,
  FixedTimeSource,
  SequentialTraceFactory,
} from '@xmled/observability'
import { bootContainer } from '../container'
import { AccountRepositoryAdapter } from '../repositories/account-repository-adapter'
import { DocumentRepositoryAdapter } from '../repositories/document-repository-adapter'
import { createApp } from '../server'

interface Harness {
  readonly url: string
  readonly logs: MemoryLogDriver
  readonly close: () => Promise<void>
}

/** Starts the real application on an ephemeral port. */
async function serve(options: { authenticated?: boolean } = {}): Promise<Harness> {
  const logs = new MemoryLogDriver()
  const logger = new Logger(logs, new FixedTimeSource(), new SequentialTraceFactory(), {
    severity: 'debug',
    scope: 'api',
  })

  const driver = new MemoryDriver()
  await new Migrator(driver, migrations).up()
  if (options.authenticated !== false) {
    await bootContainer(
      new AccountRepositoryAdapter(new AccountRepository(driver)),
      new DocumentRepositoryAdapter(new DocumentRepository(driver)),
    )
  }

  const server: Server = createApp({ driver, logger }).listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  const { port } = server.address() as AddressInfo

  const harness: Harness = {
    url: `http://127.0.0.1:${port}`,
    logs,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  }
  running.push(harness)
  return harness
}

/** Registers an account and returns its access token. */
async function tokenFor(url: string, email = 'author@example.test'): Promise<string> {
  const response = await fetch(`${url}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      name: 'Author',
      password: 'correct horse battery staple',
    }),
  })
  const session = (await response.json()) as { accessToken: string }
  return session.accessToken
}

/** Calls a document route with a bearer token. */
async function documents(
  url: string,
  token: string,
  method: string,
  path = '',
  body?: unknown,
): Promise<Response> {
  return fetch(`${url}/documents${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
}

const DRAFT = { path: 'guide.xml', title: 'Guide', content: '<guide />' }

const running: Harness[] = []

afterEach(async () => {
  await Promise.all(running.splice(0).map((harness) => harness.close()))
})

describe('the HTTP boundary', () => {
  /*
   * The regression: a request with no identity reached the browser as a 500,
   * so the client could not tell "sign in" from "the server is broken".
   */
  it('answers 401 when no identity is presented', async () => {
    const harness = await serve()

    const response = await fetch(`${harness.url}/documents`)
    const body = (await response.json()) as { code: string; message: string; traceId: string }

    expect(response.status).toBe(401)
    expect(body.code).toBe('unauthenticated')
    expect(body.traceId).toEqual(expect.any(String))
  })

  it('answers 401 for a token it did not issue', async () => {
    const harness = await serve()

    const response = await fetch(`${harness.url}/documents`, {
      headers: { Authorization: 'Bearer forged.signature' },
    })

    expect(response.status).toBe(401)
    expect(((await response.json()) as { code: string }).code).toBe('unauthenticated')
  })

  it('serves a secured route once a real token is presented', async () => {
    const harness = await serve()
    const token = await tokenFor(harness.url)

    const response = await fetch(`${harness.url}/documents`, {
      headers: { Authorization: `Bearer ${token}` },
    })

    expect(response.status).toBe(200)
  })

  it('answers 401, not 500, for wrong credentials', async () => {
    const harness = await serve()
    await tokenFor(harness.url)

    const response = await fetch(`${harness.url}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'author@example.test', password: 'wrong password entirely' }),
    })

    expect(response.status).toBe(401)
    expect(((await response.json()) as { code: string }).code).toBe('invalid-credentials')
  })

  it('answers 422 for a body that does not validate', async () => {
    const harness = await serve()

    const response = await fetch(`${harness.url}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'author@example.test' }),
    })

    expect(response.status).toBe(422)
    expect(((await response.json()) as { code: string }).code).toBe('invalid-request')
  })

  it('reports the trace on the response so a user can quote it', async () => {
    const harness = await serve()

    const response = await fetch(`${harness.url}/documents`)
    const body = (await response.json()) as { traceId: string }

    expect(response.headers.get('x-request-id')).toBe(body.traceId)
  })

  it('joins a trace the caller already started', async () => {
    const harness = await serve()

    await fetch(`${harness.url}/documents`, { headers: { 'x-request-id': 'trace-from-client' } })

    expect(harness.logs.trace('trace-from-client').length).toBeGreaterThan(0)
  })

  it('records a refusal as a warning, not an error', async () => {
    const harness = await serve()

    await fetch(`${harness.url}/documents`)

    expect(harness.logs.messagesAt('error')).toEqual([])
    expect(harness.logs.messagesAt('warning')).toContain('request refused')
  })

  it('records how long each request took', async () => {
    const harness = await serve()

    await fetch(`${harness.url}/health`)

    const served = harness.logs.records.find((record) => record.message === 'request served')
    expect(served?.context).toMatchObject({ status: 200, method: 'GET', path: '/health' })
    expect(served?.context.durationMs).toEqual(expect.any(Number))
  })
})

describe('storing documents', () => {
  /*
   * The regression: the controller answered every list with a hardcoded empty
   * array and stored nothing on write. The browser's PUT succeeded, the reload
   * came back empty, and no error was raised anywhere along the way.
   */
  it('lists a document that was written', async () => {
    const harness = await serve()
    const token = await tokenFor(harness.url)

    await documents(harness.url, token, 'PUT', '/guide', DRAFT)
    const listed = (await (await documents(harness.url, token, 'GET')).json()) as unknown[]

    expect(listed).toHaveLength(1)
    expect(listed[0]).toMatchObject({ id: 'guide', path: 'guide.xml', content: '<guide />' })
  })

  it('reads one document back', async () => {
    const harness = await serve()
    const token = await tokenFor(harness.url)

    await documents(harness.url, token, 'PUT', '/guide', DRAFT)
    const response = await documents(harness.url, token, 'GET', '/guide')

    expect(response.status).toBe(200)
    expect((await response.json()) as unknown).toMatchObject({ content: '<guide />' })
  })

  it('survives being written twice, keeping the later text', async () => {
    const harness = await serve()
    const token = await tokenFor(harness.url)

    await documents(harness.url, token, 'PUT', '/guide', DRAFT)
    await documents(harness.url, token, 'PUT', '/guide', { ...DRAFT, content: '<guide v="2" />' })
    const listed = (await (await documents(harness.url, token, 'GET')).json()) as unknown[]

    expect(listed).toHaveLength(1)
    expect(listed[0]).toMatchObject({ content: '<guide v="2" />' })
  })

  it('deletes a document', async () => {
    const harness = await serve()
    const token = await tokenFor(harness.url)
    await documents(harness.url, token, 'PUT', '/guide', DRAFT)

    const removed = await documents(harness.url, token, 'DELETE', '/guide')

    expect(removed.status).toBe(204)
    expect((await (await documents(harness.url, token, 'GET')).json()) as unknown[]).toEqual([])
  })

  it('answers 404 for a document the account does not have', async () => {
    const harness = await serve()
    const token = await tokenFor(harness.url)

    const response = await documents(harness.url, token, 'GET', '/absent')

    expect(response.status).toBe(404)
    expect(((await response.json()) as { code: string }).code).toBe('document-not-found')
  })

  it('answers 422 for a path that climbs out of the workspace', async () => {
    const harness = await serve()
    const token = await tokenFor(harness.url)

    const response = await documents(harness.url, token, 'PUT', '/escape', {
      ...DRAFT,
      path: '../../etc/passwd',
    })

    expect(response.status).toBe(422)
    expect(((await response.json()) as { code: string }).code).toBe('document-refused')
  })

  it('keeps one account’s documents out of another’s', async () => {
    const harness = await serve()
    const mine = await tokenFor(harness.url, 'author@example.test')
    const theirs = await tokenFor(harness.url, 'other@example.test')

    await documents(harness.url, mine, 'PUT', '/guide', DRAFT)

    expect((await (await documents(harness.url, theirs, 'GET')).json()) as unknown[]).toEqual([])
    expect((await documents(harness.url, theirs, 'GET', '/guide')).status).toBe(404)
  })

  it('leaves the old document alone when another account deletes that id', async () => {
    const harness = await serve()
    const mine = await tokenFor(harness.url, 'author@example.test')
    const theirs = await tokenFor(harness.url, 'other@example.test')
    await documents(harness.url, mine, 'PUT', '/guide', DRAFT)

    expect((await documents(harness.url, theirs, 'DELETE', '/guide')).status).toBe(404)
    expect((await (await documents(harness.url, mine, 'GET')).json()) as unknown[]).toHaveLength(1)
  })
})
