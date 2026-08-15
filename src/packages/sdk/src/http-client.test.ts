import { ApiError, HttpClient } from './http-client'
import { XmledClient } from './xmled-client'

function clientWith(
  responder: (url: string, init?: RequestInit) => { status: number; body: unknown },
): { client: XmledClient; calls: { url: string; init?: RequestInit }[] } {
  const calls: { url: string; init?: RequestInit }[] = []
  const fetchStub: typeof globalThis.fetch = async (input, init) => {
    const url = String(input)
    calls.push({ url, ...(init ? { init } : {}) })
    const { status, body } = responder(url, init)
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => body,
    } as Response
  }
  const http = new HttpClient({
    baseUrl: 'https://api.test',
    accessToken: () => 'token-123',
    fetch: fetchStub,
  })
  return { client: new XmledClient(http), calls }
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

  it('turns a failure status into an ApiError', async () => {
    const { client } = clientWith(() => ({ status: 401, body: { message: 'Nope', code: 'auth' } }))

    await expect(client.documents()).rejects.toThrow(ApiError)
    await expect(client.documents()).rejects.toThrow('Nope')
  })
})
