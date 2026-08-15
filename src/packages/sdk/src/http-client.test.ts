import { ApiError, HttpClient } from './http-client'
import { XmledClient } from './xmled-client'

interface Answer {
  readonly status: number
  /** Raw body, so a test can return something that is not JSON. */
  readonly body: unknown
  readonly headers?: Readonly<Record<string, string>>
}

interface Exchange {
  readonly url: string
  readonly init?: RequestInit
}

/** Builds a client whose transport answers from the given responder. */
function clientWith(responder: (url: string, init?: RequestInit) => Answer | Promise<never>): {
  client: XmledClient
  calls: Exchange[]
  exchanges: { status: number; traceId?: string }[]
} {
  const calls: Exchange[] = []
  const exchanges: { status: number; traceId?: string }[] = []

  const fetchStub: typeof globalThis.fetch = async (input, init) => {
    const url = String(input)
    calls.push({ url, ...(init ? { init } : {}) })
    const answer = await responder(url, init)
    const text = typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body)
    return {
      ok: answer.status >= 200 && answer.status < 300,
      status: answer.status,
      text: async () => text,
      headers: { get: (name: string) => answer.headers?.[name.toLowerCase()] ?? null },
    } as unknown as Response
  }

  const http = new HttpClient({
    baseUrl: 'https://api.test',
    accessToken: () => 'token-123',
    fetch: fetchStub,
    onExchange: (exchange) =>
      exchanges.push({
        status: exchange.status,
        ...(exchange.traceId ? { traceId: exchange.traceId } : {}),
      }),
  })
  return { client: new XmledClient(http), calls, exchanges }
}

describe('XmledClient', () => {
  it('sends the access token and decodes the answer', async () => {
    const { client, calls } = clientWith(() => ({ status: 200, body: [{ id: 'guide' }] }))

    const documents = await client.documents()

    expect(documents).toEqual([{ id: 'guide' }])
    expect(calls[0]?.url).toBe('https://api.test/documents')
    expect((calls[0]?.init?.headers as Record<string, string>).Authorization).toBe(
      'Bearer token-123',
    )
  })

  it('encodes the identifier in the path', async () => {
    const { client, calls } = clientWith(() => ({ status: 200, body: {} }))

    await client.document('chapters/one')

    expect(calls[0]?.url).toBe('https://api.test/documents/chapters%2Fone')
  })

  it('posts credentials as JSON', async () => {
    const { client, calls } = clientWith(() => ({ status: 200, body: { accessToken: 'a' } }))

    await client.signIn({ email: 'author@example.test', password: 'correct horse battery' })

    expect(calls[0]?.init?.method).toBe('POST')
    expect(JSON.parse(String(calls[0]?.init?.body))).toMatchObject({ email: 'author@example.test' })
  })
})

/** Runs a call that must fail, and returns the error it produced. */
async function failureOf(run: () => Promise<unknown>): Promise<ApiError> {
  try {
    await run()
  } catch (error) {
    return error as ApiError
  }
  throw new Error('Expected the call to fail, but it succeeded')
}

describe('failures reaching the caller', () => {
  it('keeps what the boundary said', async () => {
    const { client } = clientWith(() => ({
      status: 401,
      body: { message: 'Authentication is required', code: 'unauthenticated', traceId: 'trace-9' },
    }))

    const failure = await failureOf(() => client.documents())

    expect(failure).toBeInstanceOf(ApiError)
    expect(failure.status).toBe(401)
    expect(failure.code).toBe('unauthenticated')
    expect(failure.traceId).toBe('trace-9')
    expect(failure.isUnauthorized).toBe(true)
    expect(failure.isServerFault).toBe(false)
  })

  /*
   * A gateway or proxy answers with HTML, not JSON. Parsing used to throw a
   * SyntaxError, so the caller reported a parse failure instead of the status
   * the server actually gave.
   */
  it('survives a failure body that is not JSON', async () => {
    const { client } = clientWith(() => ({
      status: 502,
      body: '<html><body>Bad Gateway</body></html>',
    }))

    const failure = await failureOf(() => client.documents())

    expect(failure).toBeInstanceOf(ApiError)
    expect(failure.status).toBe(502)
    expect(failure.isServerFault).toBe(true)
    expect(failure.message).toContain('Bad Gateway')
  })

  it('reports an unreachable server as an ApiError rather than a network throw', async () => {
    const { client } = clientWith(() => Promise.reject(new Error('Failed to fetch')))

    const failure = await failureOf(() => client.documents())

    expect(failure).toBeInstanceOf(ApiError)
    expect(failure.isOffline).toBe(true)
    expect(failure.code).toBe('unreachable')
    expect(failure.message).toContain('could not be reached')
  })

  it('describes an empty failure body', async () => {
    const { client } = clientWith(() => ({ status: 500, body: '' }))

    const failure = await failureOf(() => client.documents())

    expect(failure.status).toBe(500)
    expect(failure.message).toContain('500')
  })
})

describe('observability at the edge', () => {
  it('reports every exchange with its trace', async () => {
    const { client, exchanges } = clientWith(() => ({
      status: 200,
      body: [],
      headers: { 'x-request-id': 'trace-77' },
    }))

    await client.documents()

    expect(exchanges).toEqual([{ status: 200, traceId: 'trace-77' }])
  })

  it('reports a failed exchange too', async () => {
    const { client, exchanges } = clientWith(() => ({ status: 401, body: { message: 'nope' } }))

    await client.documents().catch(() => undefined)

    expect(exchanges[0]?.status).toBe(401)
  })
})
